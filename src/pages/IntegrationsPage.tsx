import { Check, Copy, Play, Plug, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { PLATFORM_META, PlatformGlyph, formatRelativeTime } from '../components/PlatformMeta';
import type { PlatformId, PlatformIntegration } from '../types';

interface IntegrationsPageProps {
  onChanged: () => void;
  notify: (msg: string) => void;
}

const SETUP_NOTES: Record<PlatformId, string> = {
  whatsapp: 'من Meta Developers ← WhatsApp ← Configuration، الصق رابط Webhook وأدخل Verify Token ثم فعّل اشتراك messages.',
  instagram: 'من تطبيق Meta ← Instagram Webhooks، الصق الرابط وفعّل messages و comments للرد التلقائي على الرسائل والتعليقات.',
  facebook: 'من Meta ← Messenger / Page Webhooks، الصق الرابط وفعّل messages و feed لمتابعة رسائل الماسنجر وتعليقات المنشورات.',
  telegram: 'استخدم Telegram Bot API setWebhook لتوجيه تحديثات البوت مباشرة إلى هذا الرابط مع رمز الحماية الاختياري.',
  tiktok: 'اربط TikTok Business Messaging أو Webhook التعليقات بهذا الرابط لتحويل تعليقات الفيديوهات إلى محادثات فعالة.',
};

export function IntegrationsPage({ onChanged, notify }: IntegrationsPageProps) {
  const [items, setItems] = useState<PlatformIntegration[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const baseUrl = window.location.origin;

  const load = async () => {
    const res = await api.getIntegrations();
    setItems(res.integrations);
  };

  useEffect(() => {
    void load();
  }, []);

  const updateField = (id: PlatformId, patch: Partial<PlatformIntegration>) => {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleSave = async (item: PlatformIntegration) => {
    const res = await api.updateIntegration(item.id, {
      enabled: item.enabled,
      verify_token: item.verify_token,
      access_token: item.access_token,
      account_id: item.account_id,
      webhook_secret: item.webhook_secret,
    });
    setItems(res.integrations);
    onChanged();
    notify(`تم حفظ إعدادات ${PLATFORM_META[item.id].label}`);
  };

  const handleCopy = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    notify('تم نسخ رابط Webhook');
    setTimeout(() => setCopiedId(null), 1600);
  };

  const handleTest = async (item: PlatformIntegration) => {
    setTestingId(item.id);
    try {
      const res = await api.testWebhook(item.id, {
        channelType: item.supports_comments ? 'comment' : 'dm',
      });
      setItems(res.integrations);
      onChanged();
      notify(`نجح اختبار Webhook لـ ${PLATFORM_META[item.id].label}! أُضيفت محادثة تجريبية للصندوق.`);
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div>
      <div className="info-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Plug size={18} />
          <span>
            كل منصة إلها رابط <strong>Webhook مستقل</strong> ومعالج آلي موحّد. تگدر الآن تضغط <strong>«اختبار Webhook»</strong> لأي منصة حتى تشوف استقبال الرسالة والرد الذكي مباشرة داخل الصندوق.
          </span>
        </div>
      </div>

      <div className="cards-grid-2">
        {items.map((item) => {
          const meta = PLATFORM_META[item.id];
          const webhookUrl = `${baseUrl}/webhooks/${item.id}`;
          return (
            <article className="card" key={item.id}>
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className={`platform-avatar ${item.id}`}>
                    <PlatformGlyph platform={item.id} size={18} />
                  </div>
                  <div>
                    <h2 className="card-title">{item.name}</h2>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span className={`status-dot ${item.connected ? 'green' : 'amber'}`} />
                        {item.connected ? 'مهيأ ومتصل' : 'جاهز لإدخال المفتاح'}
                      </span>
                      <span>• {item.messages_received} رسالة</span>
                      {item.last_webhook_at && <span>• آخر حدث {formatRelativeTime(item.last_webhook_at)}</span>}
                    </div>
                  </div>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) => updateField(item.id, { enabled: e.target.checked })}
                  />
                  <span className="switch-track" />
                </label>
              </div>

              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label className="field-label">رابط Webhook المخصص</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <div className="mono-box" style={{ flex: 1 }}>{webhookUrl}</div>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => void handleCopy(item.id, webhookUrl)}
                    >
                      {copiedId === item.id ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>

                <div className="form-grid-2">
                  <div className="field">
                    <label className="field-label">Verify Token</label>
                    <input
                      className="input"
                      style={{ direction: 'ltr', textAlign: 'left', fontSize: '0.82rem' }}
                      value={item.verify_token}
                      onChange={(e) => updateField(item.id, { verify_token: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label">
                      {item.id === 'whatsapp' ? 'Phone Number ID' : item.id === 'telegram' ? 'Bot Username' : 'Page / Account ID'}
                    </label>
                    <input
                      className="input"
                      style={{ direction: 'ltr', textAlign: 'left', fontSize: '0.82rem' }}
                      placeholder="اختياري للربط المباشر"
                      value={item.account_id}
                      onChange={(e) => updateField(item.id, { account_id: e.target.value })}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label">
                    {item.id === 'telegram' ? 'Telegram Bot Token' : 'Access Token'}
                  </label>
                  <input
                    className="input"
                    type="password"
                    style={{ direction: 'ltr', textAlign: 'left', fontSize: '0.82rem' }}
                    placeholder="أدخل الرمز عند الربط الفعلي..."
                    value={item.access_token}
                    onChange={(e) => updateField(item.id, { access_token: e.target.value })}
                  />
                </div>

                <p className="field-hint" style={{ margin: 0 }}>{SETUP_NOTES[item.id]}</p>

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-soft btn-sm"
                    disabled={testingId === item.id}
                    onClick={() => void handleTest(item)}
                  >
                    <Play size={14} />
                    <span>{testingId === item.id ? 'جاري الاختبار...' : `اختبار Webhook (${meta.short})`}</span>
                  </button>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={() => void handleSave(item)}
                  >
                    <Save size={14} />
                    <span>حفظ الإعدادات</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
