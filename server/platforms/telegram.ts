import type { PlatformIntegration } from '../types.js';
import type { NormalizedInboundMessage, OutboundSendResult, PlatformAdapter } from './types.js';

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' ? (val as Record<string, unknown>) : {};
}

export const telegramAdapter: PlatformAdapter = {
  id: 'telegram',
  parseWebhook(payload: unknown): NormalizedInboundMessage[] {
    const update = asObj(payload);
    const msg = asObj(update.message || update.edited_message);
    if (!msg || !msg.chat) return [];
    const chat = asObj(msg.chat);
    const from = asObj(msg.from);
    const name = [from.first_name, from.last_name].filter(Boolean).join(' ') || String(from.username || 'مستخدم تيليجرام');

    let mediaType: 'text' | 'image' | 'audio' = 'text';
    let text = String(msg.text || msg.caption || '');

    if (msg.voice || msg.audio) {
      mediaType = 'audio';
      if (!text) text = 'رسالة صوتية عبر تيليجرام';
    } else if (Array.isArray(msg.photo) && msg.photo.length > 0) {
      mediaType = 'image';
      if (!text) text = 'صورة مرسلة عبر تيليجرام';
    }

    if (!text) return [];

    return [
      {
        platform: 'telegram',
        channelType: 'dm',
        externalUserId: String(chat.id),
        customerName: name,
        customerHandle: from.username ? `@${String(from.username)}` : String(chat.id),
        text,
        mediaType,
      },
    ];
  },

  async sendMessage(integration: PlatformIntegration, toUserId: string, text: string): Promise<OutboundSendResult> {
    if (!integration.access_token) {
      return { sent: true, mode: 'simulated', detail: 'تم حفظ رد تيليجرام محلياً (لم يُضف Bot Token بعد)' };
    }
    const res = await fetch(`https://api.telegram.org/bot${integration.access_token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: toUserId,
        text,
      }),
    });
    return {
      sent: res.ok,
      mode: 'live',
      detail: res.ok ? 'تم الإرسال عبر Telegram Bot API' : `خطأ تيليجرام: ${res.status}`,
    };
  },
};
