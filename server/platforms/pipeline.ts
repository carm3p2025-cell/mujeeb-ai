import { generateAIReply, matchCommentRule } from '../ai/engine.js';
import { addWebhookLog, bumpDailyMetric, db, getMessages, getSettings, listIntegrations } from '../db.js';
import type { AIResult, PlatformId } from '../types.js';
import { facebookAdapter, instagramAdapter, whatsappAdapter } from './meta.js';
import { telegramAdapter } from './telegram.js';
import { tiktokAdapter } from './tiktok.js';
import type { NormalizedInboundMessage, PlatformAdapter } from './types.js';

export const platformAdapters: Record<PlatformId, PlatformAdapter> = {
  whatsapp: whatsappAdapter,
  instagram: instagramAdapter,
  facebook: facebookAdapter,
  telegram: telegramAdapter,
  tiktok: tiktokAdapter,
};

export interface ProcessedInboundResult {
  conversationId: number;
  aiResult?: AIResult;
  skippedReason?: string;
}

export async function processInboundMessage(
  inbound: NormalizedInboundMessage
): Promise<ProcessedInboundResult> {
  const now = new Date().toISOString();
  const settings = getSettings();
  const integration = listIntegrations().find((i) => i.id === inbound.platform);

  // Find or create conversation
  const existing = db
    .prepare(
      `SELECT * FROM conversations WHERE platform = ? AND channel_type = ? AND external_user_id = ? LIMIT 1`
    )
    .get(inbound.platform, inbound.channelType, inbound.externalUserId) as
    | { id: number; status: string; ai_enabled: number }
    | undefined;

  let conversationId: number;
  let aiEnabled = true;

  if (existing) {
    conversationId = existing.id;
    aiEnabled = Boolean(existing.ai_enabled) && existing.status !== 'human_handoff';
  } else {
    const inserted = db
      .prepare(
        `INSERT INTO conversations
          (platform, channel_type, external_user_id, external_thread_id, customer_name, customer_handle, status, ai_enabled, unread_count, last_message_preview, last_message_at, post_title, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'ai_active', 1, 1, ?, ?, ?, ?)`
      )
      .run(
        inbound.platform,
        inbound.channelType,
        inbound.externalUserId,
        inbound.externalThreadId ?? null,
        inbound.customerName,
        inbound.customerHandle ?? null,
        inbound.text,
        now,
        inbound.postTitle ?? null,
        now
      );
    conversationId = Number(inserted.lastInsertRowid);
  }

  // Save inbound customer message
  db.prepare(
    `INSERT INTO messages
      (conversation_id, direction, sender, content, media_type, media_url, media_transcript, is_public_comment_reply, created_at)
     VALUES (?, 'inbound', 'customer', ?, ?, ?, ?, 0, ?)`
  ).run(
    conversationId,
    inbound.text,
    inbound.mediaType,
    inbound.mediaUrl ?? null,
    inbound.mediaNote ?? null,
    now
  );

  // Update platform counter
  db.prepare(
    `UPDATE platform_integrations SET messages_received = messages_received + 1, last_webhook_at = ? WHERE id = ?`
  ).run(now, inbound.platform);

  bumpDailyMetric({
    total: 1,
    comments: inbound.channelType === 'comment' ? 1 : 0,
  });

  if (!aiEnabled) {
    db.prepare(
      `UPDATE conversations SET unread_count = unread_count + 1, last_message_preview = ?, last_message_at = ? WHERE id = ?`
    ).run(inbound.text, now, conversationId);
    addWebhookLog(
      inbound.platform,
      inbound.channelType,
      'human_mode',
      `رسالة من ${inbound.customerName} (المحادثة بانتظار الموظف البشري)`,
      JSON.stringify(inbound)
    );
    return { conversationId, skippedReason: 'ai_paused_human_handoff' };
  }

  // Fetch recent history for context
  const history = getMessages(conversationId).map((m) => ({
    sender: m.sender,
    content: m.media_transcript || m.content,
  }));

  const aiResult = await generateAIReply({
    platform: inbound.platform,
    channelType: inbound.channelType,
    customerName: inbound.customerName,
    messageText: inbound.text,
    mediaType: inbound.mediaType,
    mediaNote: inbound.mediaNote,
    recentHistory: history.slice(0, -1),
  });

  // Persist transcript if AI extracted one
  if (aiResult.transcript && inbound.mediaType !== 'text') {
    db.prepare(
      `UPDATE messages SET media_transcript = ? WHERE id = (SELECT id FROM messages WHERE conversation_id = ? AND direction = 'inbound' ORDER BY id DESC LIMIT 1)`
    ).run(aiResult.transcript, conversationId);
  }

  const adapter = platformAdapters[inbound.platform];
  const matchedKnowledgeIds = JSON.stringify(aiResult.matchedKnowledge.map((k) => k.id));

  if (inbound.channelType === 'comment' && settings.comment_auto_reply_enabled) {
    const matchedRule = matchCommentRule(inbound.text, inbound.platform);
    if (matchedRule) {
      db.prepare('UPDATE comment_rules SET triggers_count = triggers_count + 1 WHERE id = ?').run(matchedRule.id);
    }

    const publicReply = aiResult.publicCommentReply || 'نورتنا عيوني 🤍 دزينالك كل التفاصيل بالخاص!';
    if (integration) {
      await adapter.sendMessage(integration, inbound.externalUserId, publicReply, {
        commentId: inbound.commentId,
        isPublicCommentReply: true,
      });
    }

    db.prepare(
      `INSERT INTO messages
        (conversation_id, direction, sender, content, media_type, is_public_comment_reply, ai_provider, ai_intent, ai_confidence, matched_knowledge_ids, created_at)
       VALUES (?, 'outbound', 'ai', ?, 'text', 1, ?, ?, ?, ?, ?)`
    ).run(
      conversationId,
      publicReply,
      aiResult.providerUsed,
      aiResult.intent,
      aiResult.confidence,
      matchedKnowledgeIds,
      new Date().toISOString()
    );

    const privateDm = aiResult.privateDmReply || aiResult.reply;
    if (settings.comment_send_dm_enabled && privateDm) {
      if (integration) {
        await adapter.sendMessage(integration, inbound.externalUserId, privateDm, {
          commentId: inbound.commentId,
          isPublicCommentReply: false,
        });
      }
      db.prepare(
        `INSERT INTO messages
          (conversation_id, direction, sender, content, media_type, is_public_comment_reply, ai_provider, ai_intent, ai_confidence, matched_knowledge_ids, created_at)
         VALUES (?, 'outbound', 'ai', ?, 'text', 0, ?, ?, ?, ?, ?)`
      ).run(
        conversationId,
        privateDm,
        aiResult.providerUsed,
        aiResult.intent,
        aiResult.confidence,
        matchedKnowledgeIds,
        new Date().toISOString()
      );
      bumpDailyMetric({ dmsFromComments: 1 });
    }

    db.prepare(
      `UPDATE conversations
       SET intent = ?, sentiment = ?, comment_public_reply = ?, last_message_preview = ?, last_message_at = ?,
           status = ?, ai_enabled = ?, handoff_reason = ?, unread_count = unread_count + ?
       WHERE id = ?`
    ).run(
      aiResult.intent,
      aiResult.sentiment,
      publicReply,
      privateDm || publicReply,
      new Date().toISOString(),
      aiResult.needsHandoff ? 'human_handoff' : 'ai_active',
      aiResult.needsHandoff ? 0 : 1,
      aiResult.needsHandoff ? aiResult.handoffReason ?? 'يتطلب متابعة بشرية' : null,
      aiResult.needsHandoff ? 1 : 0,
      conversationId
    );
  } else {
    // DM reply
    if (integration) {
      await adapter.sendMessage(integration, inbound.externalUserId, aiResult.reply);
    }

    db.prepare(
      `INSERT INTO messages
        (conversation_id, direction, sender, content, media_type, is_public_comment_reply, ai_provider, ai_intent, ai_confidence, matched_knowledge_ids, created_at)
       VALUES (?, 'outbound', 'ai', ?, 'text', 0, ?, ?, ?, ?, ?)`
    ).run(
      conversationId,
      aiResult.reply,
      aiResult.providerUsed,
      aiResult.intent,
      aiResult.confidence,
      matchedKnowledgeIds,
      new Date().toISOString()
    );

    db.prepare(
      `UPDATE conversations
       SET intent = ?, sentiment = ?, last_message_preview = ?, last_message_at = ?,
           status = ?, ai_enabled = ?, handoff_reason = ?, unread_count = unread_count + ?
       WHERE id = ?`
    ).run(
      aiResult.intent,
      aiResult.sentiment,
      aiResult.reply,
      new Date().toISOString(),
      aiResult.needsHandoff ? 'human_handoff' : 'ai_active',
      aiResult.needsHandoff ? 0 : 1,
      aiResult.needsHandoff ? aiResult.handoffReason ?? 'يتطلب متابعة بشرية' : null,
      aiResult.needsHandoff ? 1 : 0,
      conversationId
    );
  }

  bumpDailyMetric({
    ai: 1,
    handoff: aiResult.needsHandoff ? 1 : 0,
  });

  addWebhookLog(
    inbound.platform,
    inbound.channelType,
    aiResult.needsHandoff ? 'handoff' : 'processed',
    aiResult.needsHandoff
      ? `${inbound.customerName} → تحويل لموظف (${aiResult.handoffReason})`
      : `${inbound.customerName} → ${inbound.channelType === 'comment' ? 'رد عام + رسالة خاصة' : 'رد ذكي'} (${aiResult.intent})`,
    JSON.stringify({ text: inbound.text, mediaType: inbound.mediaType })
  );

  return { conversationId, aiResult };
}
