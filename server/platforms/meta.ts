import type { PlatformIntegration } from '../types.js';
import type { NormalizedInboundMessage, OutboundSendResult, PlatformAdapter } from './types.js';

// Meta Graph API v21.0 base
const GRAPH_API = 'https://graph.facebook.com/v21.0';

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

export const whatsappAdapter: PlatformAdapter = {
  id: 'whatsapp',
  parseWebhook(payload: unknown): NormalizedInboundMessage[] {
    const body = asObj(payload);
    const entries = Array.isArray(body.entry) ? body.entry : [];
    const results: NormalizedInboundMessage[] = [];

    for (const entry of entries) {
      const changes = Array.isArray(asObj(entry).changes) ? (asObj(entry).changes as unknown[]) : [];
      for (const change of changes) {
        const value = asObj(asObj(change).value);
        const contacts = Array.isArray(value.contacts) ? (value.contacts as unknown[]) : [];
        const contactName =
          String(asObj(asObj(contacts[0]).profile).name || 'عميل واتساب');
        const messages = Array.isArray(value.messages) ? (value.messages as unknown[]) : [];
        for (const msgRaw of messages) {
          const msg = asObj(msgRaw);
          const from = String(msg.from || 'unknown_wa');
          const type = String(msg.type || 'text');
          let text = '';
          let mediaType: 'text' | 'image' | 'audio' = 'text';
          if (type === 'text') {
            text = String(asObj(msg.text).body || '');
          } else if (type === 'image') {
            mediaType = 'image';
            text = String(asObj(msg.image).caption || 'صورة مرسلة من العميل');
          } else if (type === 'audio' || type === 'voice') {
            mediaType = 'audio';
            text = 'رسالة صوتية عبر واتساب';
          }
          if (text) {
            results.push({
              platform: 'whatsapp',
              channelType: 'dm',
              externalUserId: from,
              customerName: contactName,
              customerHandle: from,
              text,
              mediaType,
            });
          }
        }
      }
    }
    return results;
  },

  async sendMessage(integration: PlatformIntegration, toUserId: string, text: string): Promise<OutboundSendResult> {
    if (!integration.access_token || !integration.account_id) {
      return { sent: true, mode: 'simulated', detail: 'لم يتم إدخال رمز واتساب بعد — تم حفظ الرد محلياً' };
    }
    const res = await fetch(`${GRAPH_API}/${integration.account_id}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${integration.access_token}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: toUserId,
        type: 'text',
        text: { body: text },
      }),
    });
    return {
      sent: res.ok,
      mode: 'live',
      detail: res.ok ? 'تم الإرسال عبر WhatsApp Cloud API' : `خطأ واتساب: ${res.status}`,
    };
  },
};

export const instagramAdapter: PlatformAdapter = {
  id: 'instagram',
  parseWebhook(payload: unknown): NormalizedInboundMessage[] {
    const body = asObj(payload);
    const entries = Array.isArray(body.entry) ? body.entry : [];
    const results: NormalizedInboundMessage[] = [];

    for (const entryRaw of entries) {
      const entry = asObj(entryRaw);

      // Direct Messages (messaging)
      const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
      for (const evtRaw of messaging) {
        const evt = asObj(evtRaw);
        const message = asObj(evt.message);
        if (message.is_echo) continue;
        const senderId = String(asObj(evt.sender).id || 'ig_user');
        const attachments = Array.isArray(message.attachments) ? (message.attachments as unknown[]) : [];
        const firstAtt = asObj(attachments[0]);
        let mediaType: 'text' | 'image' | 'audio' = 'text';
        if (firstAtt.type === 'image') mediaType = 'image';
        if (firstAtt.type === 'audio') mediaType = 'audio';
        const text =
          String(message.text || (mediaType === 'audio' ? 'رسالة صوتية على إنستغرام' : mediaType === 'image' ? 'صورة على إنستغرام' : ''));
        if (text) {
          results.push({
            platform: 'instagram',
            channelType: 'dm',
            externalUserId: senderId,
            customerName: `مستخدم إنستغرام`,
            customerHandle: `@${senderId.slice(0, 10)}`,
            text,
            mediaType,
            mediaUrl: typeof asObj(firstAtt.payload).url === 'string' ? String(asObj(firstAtt.payload).url) : undefined,
          });
        }
      }

      // Comments (changes -> field: 'comments')
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const chRaw of changes) {
        const ch = asObj(chRaw);
        if (ch.field !== 'comments') continue;
        const val = asObj(ch.value);
        const from = asObj(val.from);
        const text = String(val.text || '');
        if (!text) continue;
        results.push({
          platform: 'instagram',
          channelType: 'comment',
          externalUserId: String(from.id || 'ig_commenter'),
          externalThreadId: String(asObj(val.media).id || 'ig_post'),
          commentId: String(val.id || ''),
          customerName: String(from.username || 'معلّق إنستغرام'),
          customerHandle: from.username ? `@${String(from.username)}` : undefined,
          text,
          mediaType: 'text',
          postTitle: 'منشور إنستغرام',
        });
      }
    }
    return results;
  },

  async sendMessage(integration, toUserId, text, opts): Promise<OutboundSendResult> {
    if (!integration.access_token) {
      return {
        sent: true,
        mode: 'simulated',
        detail: opts?.isPublicCommentReply ? 'رد عام محاكى على تعليق إنستغرام' : 'رسالة خاصة محاكاة على إنستغرام',
      };
    }

    if (opts?.isPublicCommentReply && opts.commentId) {
      const res = await fetch(`${GRAPH_API}/${opts.commentId}/replies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${integration.access_token}`,
        },
        body: JSON.stringify({ message: text }),
      });
      return { sent: res.ok, mode: 'live', detail: res.ok ? 'تم نشر الرد العام على التعليق' : `خطأ رد التعليق: ${res.status}` };
    }

    const recipient = opts?.commentId ? { comment_id: opts.commentId } : { id: toUserId };
    const pageId = integration.account_id || 'me';
    const res = await fetch(`${GRAPH_API}/${pageId}/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${integration.access_token}`,
      },
      body: JSON.stringify({ recipient, message: { text } }),
    });
    return { sent: res.ok, mode: 'live', detail: res.ok ? 'تم إرسال رسالة إنستغرام خاصة' : `خطأ إنستغرام DM: ${res.status}` };
  },
};

export const facebookAdapter: PlatformAdapter = {
  id: 'facebook',
  parseWebhook(payload: unknown): NormalizedInboundMessage[] {
    const body = asObj(payload);
    const entries = Array.isArray(body.entry) ? body.entry : [];
    const results: NormalizedInboundMessage[] = [];

    for (const entryRaw of entries) {
      const entry = asObj(entryRaw);

      // Messenger DMs
      const messaging = Array.isArray(entry.messaging) ? entry.messaging : [];
      for (const evtRaw of messaging) {
        const evt = asObj(evtRaw);
        const message = asObj(evt.message);
        if (message.is_echo) continue;
        const senderId = String(asObj(evt.sender).id || 'fb_user');
        const text = String(message.text || '');
        if (text) {
          results.push({
            platform: 'facebook',
            channelType: 'dm',
            externalUserId: senderId,
            customerName: 'عميل فيسبوك',
            customerHandle: senderId.slice(0, 12),
            text,
            mediaType: 'text',
          });
        }
      }

      // Page Post Comments
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const chRaw of changes) {
        const ch = asObj(chRaw);
        if (ch.field !== 'feed') continue;
        const val = asObj(ch.value);
        if (val.item !== 'comment' || val.verb !== 'add') continue;
        const from = asObj(val.from);
        const text = String(val.message || '');
        if (!text) continue;
        results.push({
          platform: 'facebook',
          channelType: 'comment',
          externalUserId: String(from.id || 'fb_commenter'),
          externalThreadId: String(val.post_id || 'fb_post'),
          commentId: String(val.comment_id || ''),
          customerName: String(from.name || 'معلّق فيسبوك'),
          text,
          mediaType: 'text',
          postTitle: 'منشور صفحة فيسبوك',
        });
      }
    }
    return results;
  },

  async sendMessage(integration, toUserId, text, opts): Promise<OutboundSendResult> {
    if (!integration.access_token) {
      return {
        sent: true,
        mode: 'simulated',
        detail: opts?.isPublicCommentReply ? 'رد عام محاكى على تعليق فيسبوك' : 'رسالة ماسنجر محاكاة',
      };
    }

    if (opts?.isPublicCommentReply && opts.commentId) {
      const res = await fetch(`${GRAPH_API}/${opts.commentId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${integration.access_token}`,
        },
        body: JSON.stringify({ message: text }),
      });
      return { sent: res.ok, mode: 'live', detail: res.ok ? 'تم نشر الرد على تعليق فيسبوك' : `خطأ فيسبوك: ${res.status}` };
    }

    const recipient = opts?.commentId ? { comment_id: opts.commentId } : { id: toUserId };
    const res = await fetch(`${GRAPH_API}/me/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${integration.access_token}`,
      },
      body: JSON.stringify({ recipient, message: { text } }),
    });
    return { sent: res.ok, mode: 'live', detail: res.ok ? 'تم إرسال رسالة ماسنجر' : `خطأ ماسنجر: ${res.status}` };
  },
};
