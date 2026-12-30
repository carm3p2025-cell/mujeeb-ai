import { Router } from 'express';
import { addWebhookLog, listIntegrations } from '../db.js';
import { platformAdapters, processInboundMessage } from '../platforms/pipeline.js';
import type { PlatformId } from '../types.js';

const router = Router();
const VALID_PLATFORMS: PlatformId[] = ['whatsapp', 'instagram', 'facebook', 'telegram', 'tiktok'];

// Meta webhook verification (GET)
router.get('/:platform', (req, res) => {
  const platform = req.params.platform as PlatformId;
  if (!VALID_PLATFORMS.includes(platform)) {
    res.status(404).send('Unknown platform');
    return;
  }

  const mode = String(req.query['hub.mode'] || '');
  const token = String(req.query['hub.verify_token'] || '');
  const challenge = String(req.query['hub.challenge'] || '');
  const integration = listIntegrations().find((i) => i.id === platform);

  if (mode === 'subscribe' && integration && token === integration.verify_token) {
    addWebhookLog(platform, 'verify', 'ok', 'تم التحقق من رابط Webhook بنجاح');
    res.status(200).send(challenge);
    return;
  }

  if (challenge) {
    res.status(403).send('Verification token mismatch');
    return;
  }

  res.json({
    ok: true,
    platform,
    message: 'Webhook endpoint جاهز لاستقبال الطلبات',
  });
});

// Unified inbound webhook receiver (POST)
router.post('/:platform', async (req, res) => {
  const platform = req.params.platform as PlatformId;
  if (!VALID_PLATFORMS.includes(platform)) {
    res.status(404).json({ error: 'Unknown platform' });
    return;
  }

  const integration = listIntegrations().find((i) => i.id === platform);
  if (integration && !integration.enabled) {
    res.status(200).json({ ok: true, skipped: 'platform_disabled' });
    return;
  }

  // Optional Telegram secret header verification
  if (platform === 'telegram' && integration?.webhook_secret) {
    const headerSecret = req.headers['x-telegram-bot-api-secret-token'];
    if (headerSecret !== integration.webhook_secret) {
      res.status(401).json({ error: 'Invalid Telegram secret' });
      return;
    }
  }

  try {
    const adapter = platformAdapters[platform];
    const events = adapter.parseWebhook(req.body);
    const processed = [];

    for (const evt of events) {
      const result = await processInboundMessage(evt);
      processed.push(result);
    }

    if (events.length === 0) {
      addWebhookLog(platform, 'unknown', 'ignored', 'تم استلام حدث لا يحتوي رسالة نصية أو وسائط', JSON.stringify(req.body));
    }

    res.status(200).json({ ok: true, count: processed.length, processed });
  } catch (err) {
    console.error(`[Webhook:${platform}] error`, err);
    addWebhookLog(platform, 'error', 'error', err instanceof Error ? err.message : 'خطأ في معالجة Webhook');
    res.status(500).json({ ok: false, error: 'Webhook processing failed' });
  }
});

export default router;
