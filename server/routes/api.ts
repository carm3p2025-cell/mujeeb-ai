import { Router } from 'express';
import { generateAIReply, getActiveAIStatus } from '../ai/engine.js';
import {
  addWebhookLog,
  bumpDailyMetric,
  db,
  getMessages,
  getSettings,
  listCommentRules,
  listConversations,
  listIntegrations,
  listKnowledge,
  updateSettings,
} from '../db.js';
import { retrieveKnowledge } from '../knowledge.js';
import { platformAdapters, processInboundMessage } from '../platforms/pipeline.js';
import type { ConversationChannelType, MessageMediaType, PlatformId } from '../types.js';

const router = Router();

// --- Overview & Analytics ---
router.get('/overview', (_req, res) => {
  const dailyMetrics = db
    .prepare('SELECT * FROM daily_metrics ORDER BY date ASC LIMIT 14')
    .all() as Array<{
    date: string;
    total_messages: number;
    ai_replies: number;
    human_handoffs: number;
    comments_processed: number;
    dms_from_comments: number;
    avg_response_seconds: number;
  }>;

  const totals = dailyMetrics.reduce(
    (acc, d) => ({
      totalMessages: acc.totalMessages + d.total_messages,
      aiReplies: acc.aiReplies + d.ai_replies,
      humanHandoffs: acc.humanHandoffs + d.human_handoffs,
      commentsProcessed: acc.commentsProcessed + d.comments_processed,
      dmsFromComments: acc.dmsFromComments + d.dms_from_comments,
    }),
    { totalMessages: 0, aiReplies: 0, humanHandoffs: 0, commentsProcessed: 0, dmsFromComments: 0 }
  );

  const avgResponseSeconds =
    dailyMetrics.length > 0
      ? Number(
          (
            dailyMetrics.reduce((sum, d) => sum + d.avg_response_seconds, 0) /
            dailyMetrics.length
          ).toFixed(1)
        )
      : 1.6;

  const aiResolutionRate =
    totals.totalMessages > 0
      ? Number((((totals.totalMessages - totals.humanHandoffs) / totals.totalMessages) * 100).toFixed(1))
      : 0;

  const commentDmConversion =
    totals.commentsProcessed > 0
      ? Number(((totals.dmsFromComments / totals.commentsProcessed) * 100).toFixed(1))
      : 0;

  const integrations = listIntegrations();
  const conversations = listConversations();
  const handoffQueue = conversations.filter((c) => c.status === 'human_handoff');
  const unreadTotal = conversations.reduce((sum, c) => sum + c.unread_count, 0);

  const intentCounts = new Map<string, number>();
  for (const conv of conversations) {
    if (conv.intent) {
      intentCounts.set(conv.intent, (intentCounts.get(conv.intent) ?? 0) + 1);
    }
  }

  const webhookLogs = db
    .prepare('SELECT * FROM webhook_logs ORDER BY id DESC LIMIT 8')
    .all();

  res.json({
    kpis: {
      totalMessages: totals.totalMessages,
      aiReplies: totals.aiReplies,
      humanHandoffs: totals.humanHandoffs,
      aiResolutionRate,
      avgResponseSeconds,
      commentsProcessed: totals.commentsProcessed,
      dmsFromComments: totals.dmsFromComments,
      commentDmConversion,
      activeHandoffCount: handoffQueue.length,
      unreadTotal,
    },
    dailyMetrics,
    platforms: integrations.map((p) => ({
      id: p.id,
      name: p.name,
      connected: p.connected,
      enabled: p.enabled,
      messages_received: p.messages_received,
      supports_comments: p.supports_comments,
    })),
    topIntents: Array.from(intentCounts.entries())
      .map(([intent, count]) => ({ intent, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    handoffQueue,
    webhookLogs,
    aiStatus: getActiveAIStatus(),
  });
});

// --- Conversations & Omnichannel Inbox ---
router.get('/conversations', (req, res) => {
  const { platform, status, channelType, q } = req.query;
  let items = listConversations();

  if (platform && platform !== 'all') {
    items = items.filter((c) => c.platform === platform);
  }
  if (status && status !== 'all') {
    items = items.filter((c) => c.status === status);
  }
  if (channelType && channelType !== 'all') {
    items = items.filter((c) => c.channel_type === channelType);
  }
  if (typeof q === 'string' && q.trim()) {
    const query = q.trim().toLowerCase();
    items = items.filter(
      (c) =>
        c.customer_name.toLowerCase().includes(query) ||
        (c.customer_handle || '').toLowerCase().includes(query) ||
        c.last_message_preview.toLowerCase().includes(query) ||
        (c.intent || '').toLowerCase().includes(query)
    );
  }

  res.json({ conversations: items });
});

router.get('/conversations/:id', (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const messages = getMessages(id);
  res.json({
    conversation: { ...conv, ai_enabled: Boolean(conv.ai_enabled) },
    messages,
  });
});

router.patch('/conversations/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  const { status, ai_enabled, handoff_reason, unread_count } = req.body as {
    status?: 'ai_active' | 'human_handoff' | 'resolved';
    ai_enabled?: boolean;
    handoff_reason?: string | null;
    unread_count?: number;
  };

  const nextStatus = status ?? String(existing.status);
  const nextAiEnabled =
    ai_enabled !== undefined ? (ai_enabled ? 1 : 0) : nextStatus === 'human_handoff' ? 0 : nextStatus === 'ai_active' ? 1 : Number(existing.ai_enabled);
  const nextReason =
    handoff_reason !== undefined
      ? handoff_reason
      : nextStatus === 'ai_active' || nextStatus === 'resolved'
        ? null
        : (existing.handoff_reason as string | null);
  const nextUnread = unread_count !== undefined ? unread_count : Number(existing.unread_count);

  db.prepare(
    `UPDATE conversations SET status = ?, ai_enabled = ?, handoff_reason = ?, unread_count = ? WHERE id = ?`
  ).run(nextStatus, nextAiEnabled, nextReason, nextUnread, id);

  if (status && status !== existing.status) {
    const label =
      status === 'human_handoff'
        ? 'تم تحويل المحادثة لموظف بشري وإيقاف الرد الآلي.'
        : status === 'resolved'
          ? 'تم إغلاق المحادثة وحلها.'
          : 'تم إعادة تفعيل الرد الآلي بالذكاء الاصطناعي لهذه المحادثة.';
    db.prepare(
      `INSERT INTO messages (conversation_id, direction, sender, content, media_type, is_public_comment_reply, created_at)
       VALUES (?, 'outbound', 'system', ?, 'text', 0, ?)`
    ).run(id, label, new Date().toISOString());
  }

  const updated = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
  res.json({
    conversation: { ...updated, ai_enabled: Boolean(updated?.ai_enabled) },
    messages: getMessages(id),
  });
});

router.post('/conversations/:id/reply', async (req, res) => {
  const id = Number(req.params.id);
  const { content, isPublicCommentReply } = req.body as {
    content?: string;
    isPublicCommentReply?: boolean;
  };
  if (!content?.trim()) {
    res.status(400).json({ error: 'Reply content is required' });
    return;
  }

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as
    | { id: number; platform: PlatformId; external_user_id: string }
    | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  const integration = listIntegrations().find((i) => i.id === conv.platform);
  const adapter = platformAdapters[conv.platform];
  let delivery = { sent: true, mode: 'simulated' as const, detail: 'تم الحفظ' };

  if (integration && adapter) {
    const sendRes = await adapter.sendMessage(integration, conv.external_user_id, content.trim(), {
      isPublicCommentReply: Boolean(isPublicCommentReply),
    });
    delivery = { sent: sendRes.sent, mode: 'simulated', detail: sendRes.detail || 'تم الإرسال' };
  }

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO messages (conversation_id, direction, sender, content, media_type, is_public_comment_reply, created_at)
     VALUES (?, 'outbound', 'human', ?, 'text', ?, ?)`
  ).run(id, content.trim(), isPublicCommentReply ? 1 : 0, now);

  db.prepare(
    `UPDATE conversations SET last_message_preview = ?, last_message_at = ?, unread_count = 0 WHERE id = ?`
  ).run(content.trim(), now, id);

  bumpDailyMetric({ total: 1 });

  res.json({
    ok: true,
    delivery,
    messages: getMessages(id),
  });
});

router.post('/conversations/:id/suggest', async (req, res) => {
  const id = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(id) as
    | { id: number; platform: PlatformId; channel_type: ConversationChannelType; customer_name: string }
    | undefined;
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }
  const messages = getMessages(id);
  const lastCustomer = [...messages].reverse().find((m) => m.sender === 'customer');
  if (!lastCustomer) {
    res.json({ suggestion: getSettings().welcome_message });
    return;
  }

  const aiResult = await generateAIReply({
    platform: conv.platform,
    channelType: conv.channel_type,
    customerName: conv.customer_name,
    messageText: lastCustomer.media_transcript || lastCustomer.content,
    mediaType: lastCustomer.media_type,
    mediaNote: lastCustomer.media_transcript ?? undefined,
    recentHistory: messages.map((m) => ({ sender: m.sender, content: m.content })),
  });

  res.json({
    suggestion: aiResult.reply,
    provider: aiResult.providerUsed,
    intent: aiResult.intent,
    matchedKnowledge: aiResult.matchedKnowledge,
  });
});

// --- Knowledge Base CRUD ---
router.get('/knowledge', (_req, res) => {
  res.json({ items: listKnowledge() });
});

router.post('/knowledge', (req, res) => {
  const { title, category, content, keywords, price, active } = req.body as {
    title?: string;
    category?: string;
    content?: string;
    keywords?: string;
    price?: string;
    active?: boolean;
  };
  if (!title?.trim() || !content?.trim()) {
    res.status(400).json({ error: 'العنوان والمحتوى مطلوبان' });
    return;
  }
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO knowledge_items (title, category, content, keywords, price, active, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title.trim(), category || 'general', content.trim(), keywords || '', price || null, active === false ? 0 : 1, now);

  res.status(201).json({
    id: Number(result.lastInsertRowid),
    items: listKnowledge(),
  });
});

router.put('/knowledge/:id', (req, res) => {
  const id = Number(req.params.id);
  const { title, category, content, keywords, price, active } = req.body as {
    title?: string;
    category?: string;
    content?: string;
    keywords?: string;
    price?: string | null;
    active?: boolean;
  };
  const existing = db.prepare('SELECT * FROM knowledge_items WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  db.prepare(
    `UPDATE knowledge_items
     SET title = ?, category = ?, content = ?, keywords = ?, price = ?, active = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    title?.trim() ?? String(existing.title),
    category ?? String(existing.category),
    content?.trim() ?? String(existing.content),
    keywords ?? String(existing.keywords),
    price !== undefined ? price : (existing.price as string | null),
    active !== undefined ? (active ? 1 : 0) : Number(existing.active),
    new Date().toISOString(),
    id
  );
  res.json({ items: listKnowledge() });
});

router.delete('/knowledge/:id', (req, res) => {
  db.prepare('DELETE FROM knowledge_items WHERE id = ?').run(Number(req.params.id));
  res.json({ items: listKnowledge() });
});

router.post('/knowledge/test', (req, res) => {
  const { query } = req.body as { query?: string };
  const matches = retrieveKnowledge(query || '', listKnowledge(), 5);
  res.json({ matches });
});

// --- Comment Automation Rules ---
router.get('/comment-rules', (_req, res) => {
  res.json({ rules: listCommentRules() });
});

router.post('/comment-rules', (req, res) => {
  const { name, platform, keywords, public_reply_template, send_private_dm, ai_private_dm, private_dm_template, active } =
    req.body as Record<string, unknown>;
  if (!name || !public_reply_template) {
    res.status(400).json({ error: 'اسم القاعدة ونص الرد العام مطلوبان' });
    return;
  }
  db.prepare(
    `INSERT INTO comment_rules
      (name, platform, keywords, public_reply_template, send_private_dm, ai_private_dm, private_dm_template, active, triggers_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
  ).run(
    String(name),
    String(platform || 'all'),
    String(keywords || ''),
    String(public_reply_template),
    send_private_dm === false ? 0 : 1,
    ai_private_dm === false ? 0 : 1,
    private_dm_template ? String(private_dm_template) : null,
    active === false ? 0 : 1,
    new Date().toISOString()
  );
  res.status(201).json({ rules: listCommentRules() });
});

router.put('/comment-rules/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM comment_rules WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Rule not found' });
    return;
  }
  const b = req.body as Record<string, unknown>;
  db.prepare(
    `UPDATE comment_rules
     SET name = ?, platform = ?, keywords = ?, public_reply_template = ?, send_private_dm = ?, ai_private_dm = ?, private_dm_template = ?, active = ?
     WHERE id = ?`
  ).run(
    b.name !== undefined ? String(b.name) : String(existing.name),
    b.platform !== undefined ? String(b.platform) : String(existing.platform),
    b.keywords !== undefined ? String(b.keywords) : String(existing.keywords),
    b.public_reply_template !== undefined ? String(b.public_reply_template) : String(existing.public_reply_template),
    b.send_private_dm !== undefined ? (b.send_private_dm ? 1 : 0) : Number(existing.send_private_dm),
    b.ai_private_dm !== undefined ? (b.ai_private_dm ? 1 : 0) : Number(existing.ai_private_dm),
    b.private_dm_template !== undefined ? (b.private_dm_template ? String(b.private_dm_template) : null) : (existing.private_dm_template as string | null),
    b.active !== undefined ? (b.active ? 1 : 0) : Number(existing.active),
    id
  );
  res.json({ rules: listCommentRules() });
});

router.delete('/comment-rules/:id', (req, res) => {
  db.prepare('DELETE FROM comment_rules WHERE id = ?').run(Number(req.params.id));
  res.json({ rules: listCommentRules() });
});

// --- Platform Integrations ---
router.get('/integrations', (_req, res) => {
  res.json({ integrations: listIntegrations() });
});

router.put('/integrations/:id', (req, res) => {
  const id = req.params.id as PlatformId;
  const existing = db.prepare('SELECT * FROM platform_integrations WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Platform not found' });
    return;
  }
  const b = req.body as Record<string, unknown>;
  const accessToken = b.access_token !== undefined ? String(b.access_token) : String(existing.access_token);
  const connected = b.connected !== undefined ? (b.connected ? 1 : 0) : accessToken ? 1 : Number(existing.connected);
  db.prepare(
    `UPDATE platform_integrations
     SET enabled = ?, connected = ?, verify_token = ?, access_token = ?, account_id = ?, webhook_secret = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    b.enabled !== undefined ? (b.enabled ? 1 : 0) : Number(existing.enabled),
    connected,
    b.verify_token !== undefined ? String(b.verify_token) : String(existing.verify_token),
    accessToken,
    b.account_id !== undefined ? String(b.account_id) : String(existing.account_id),
    b.webhook_secret !== undefined ? String(b.webhook_secret) : String(existing.webhook_secret),
    new Date().toISOString(),
    id
  );
  addWebhookLog(id, 'config', 'ok', 'تم تحديث إعدادات الربط ورمز التحقق');
  res.json({ integrations: listIntegrations() });
});

router.post('/integrations/:id/test-webhook', async (req, res) => {
  const id = req.params.id as PlatformId;
  const channelType: ConversationChannelType =
    req.body?.channelType === 'comment' && (id === 'instagram' || id === 'facebook' || id === 'tiktok')
      ? 'comment'
      : 'dm';
  const text = String(req.body?.text || (channelType === 'comment' ? 'بيش السعر وأكو توصيل للمحافظات؟' : 'هلا، أريد أعرف سعر الباقة الذهبية والتوصيل لبغداد'));
  const result = await processInboundMessage({
    platform: id,
    channelType,
    externalUserId: `test_${id}_${Date.now()}`,
    customerName: 'عميل اختبار (Webhook)',
    customerHandle: `@test_${id}`,
    text,
    mediaType: 'text',
    postTitle: channelType === 'comment' ? 'منشور تجريبي لاختبار الرد الآلي' : undefined,
  });

  res.json({
    ok: true,
    result,
    integrations: listIntegrations(),
  });
});

// --- Business & AI Settings ---
router.get('/settings', (_req, res) => {
  res.json({
    settings: getSettings(),
    aiStatus: getActiveAIStatus(),
  });
});

router.put('/settings', (req, res) => {
  const updated = updateSettings(req.body || {});
  res.json({
    settings: updated,
    aiStatus: getActiveAIStatus(),
  });
});

// --- Live AI Simulator / Playground ---
router.post('/simulator', async (req, res) => {
  const {
    platform = 'instagram',
    channelType = 'dm',
    customerName = 'زبون تجريبي',
    messageText = '',
    mediaType = 'text',
    mediaBase64,
    mediaMimeType,
    mediaNote,
    forceProvider,
    saveToInbox = false,
  } = req.body as {
    platform?: PlatformId;
    channelType?: ConversationChannelType;
    customerName?: string;
    messageText?: string;
    mediaType?: MessageMediaType;
    mediaBase64?: string;
    mediaMimeType?: string;
    mediaNote?: string;
    forceProvider?: 'auto' | 'gemini' | 'openai' | 'simulator';
    saveToInbox?: boolean;
  };

  if (saveToInbox) {
    const processed = await processInboundMessage({
      platform,
      channelType,
      externalUserId: `sim_${Date.now()}`,
      customerName,
      customerHandle: '@simulator',
      text: messageText || (mediaType === 'audio' ? 'رسالة صوتية تجريبية' : 'صورة تجريبية'),
      mediaType,
      mediaNote,
      postTitle: channelType === 'comment' ? 'منشور تجريبي من المحاكي الذكي' : undefined,
    });
    res.json({ result: processed.aiResult, conversationId: processed.conversationId });
    return;
  }

  const result = await generateAIReply({
    platform,
    channelType,
    customerName,
    messageText,
    mediaType,
    mediaBase64,
    mediaMimeType,
    mediaNote,
    forceProvider,
  });

  res.json({ result });
});

export default router;
