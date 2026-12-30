import { Bot, Save, ShieldAlert, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import type { AIStatus, BusinessSettings } from '../types';

interface SettingsPageProps {
  onChanged: () => void;
  notify: (msg: string) => void;
}

export function SettingsPage({ onChanged, notify }: SettingsPageProps) {
  const [form, setForm] = useState<BusinessSettings | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await api.getSettings();
      setForm(res.settings);
      setAiStatus(res.aiStatus);
    })();
  }, []);

  if (!form) {
    return <div className="empty-state">جاري تحميل الإعدادات...</div>;
  }

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.updateSettings(form);
      setForm(res.settings);
      setAiStatus(res.aiStatus);
      onChanged();
      notify('تم حفظ إعدادات النشاط والذكاء الاصطناعي بنجاح');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Business Profile */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Store size={18} color="var(--brand)" />
            <div>
              <h2 className="card-title">هوية النشاط التجاري (قابل للتخصيص لأي مشروع)</h2>
              <p className="card-subtitle">غيّر هذه البيانات ليتكلم مُجيب باسم متجرك، عيادتك، مطعمك أو شركتك</p>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">اسم النشاط التجاري</label>
              <input
                className="input"
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">نوع النشاط</label>
              <input
                className="input"
                placeholder="مثال: متجر إلكتروني، عيادة أسنان، مطعم، شركة سفر..."
                value={form.business_type}
                onChange={(e) => setForm({ ...form, business_type: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label">وصف مختصر للنشاط</label>
            <textarea
              className="textarea"
              value={form.business_description}
              onChange={(e) => setForm({ ...form, business_description: e.target.value })}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">ساعات الدوام</label>
              <input
                className="input"
                value={form.working_hours}
                onChange={(e) => setForm({ ...form, working_hours: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">رقم التواصل</label>
              <input
                className="input"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label">العنوان والموقع</label>
            <input
              className="input"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
        </div>
      </section>

      {/* AI Provider & Iraqi Dialect */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Bot size={18} color="var(--brand)" />
            <div>
              <h2 className="card-title">مزوّد الذكاء الاصطناعي واللهجة العراقية</h2>
              <p className="card-subtitle">
                الوضع النشط حالياً:{' '}
                <strong>
                  {aiStatus?.activeProvider === 'gemini'
                    ? 'Google Gemini (مباشر)'
                    : aiStatus?.activeProvider === 'openai'
                      ? 'OpenAI GPT (مباشر)'
                      : 'المحاكاة الذكية (بدون API Key)'}
                </strong>
              </p>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">اختيار مزوّد الذكاء</label>
              <select
                className="select"
                value={form.ai_provider}
                onChange={(e) => setForm({ ...form, ai_provider: e.target.value as BusinessSettings['ai_provider'] })}
              >
                <option value="auto">تلقائي (Gemini ← OpenAI ← المحاكاة)</option>
                <option value="gemini">Google Gemini (ممتاز للصوت والصور واللهجة العراقية)</option>
                <option value="openai">OpenAI (GPT-4o / Vision / Whisper)</option>
                <option value="simulator">وضع المحاكاة المحلي فقط</option>
              </select>
            </div>

            <div className="field">
              <label className="field-label">درجة اللهجة العراقية</label>
              <select
                className="select"
                value={form.dialect_level}
                onChange={(e) => setForm({ ...form, dialect_level: e.target.value as BusinessSettings['dialect_level'] })}
              >
                <option value="warm_iraqi">عراقية ودودة ودافئة واحترافية (هلا بيك عيوني، تدلل)</option>
                <option value="balanced_iraqi">عراقية متوازنة ورسمية نوعاً ما</option>
                <option value="formal_iraqi">فصحى مبسطة بلمسة عراقية لطيفة</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">Gemini API Key (اختياري)</label>
              <input
                className="input"
                type="password"
                style={{ direction: 'ltr', textAlign: 'left' }}
                placeholder="AIza..."
                value={form.gemini_api_key}
                onChange={(e) => setForm({ ...form, gemini_api_key: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">نموذج Gemini</label>
              <input
                className="input"
                style={{ direction: 'ltr', textAlign: 'left' }}
                value={form.gemini_model}
                onChange={(e) => setForm({ ...form, gemini_model: e.target.value })}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">OpenAI API Key (اختياري)</label>
              <input
                className="input"
                type="password"
                style={{ direction: 'ltr', textAlign: 'left' }}
                placeholder="sk-..."
                value={form.openai_api_key}
                onChange={(e) => setForm({ ...form, openai_api_key: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">نموذج OpenAI</label>
              <input
                className="input"
                style={{ direction: 'ltr', textAlign: 'left' }}
                value={form.openai_model}
                onChange={(e) => setForm({ ...form, openai_model: e.target.value })}
              />
            </div>
          </div>

          <div className="field">
            <label className="field-label">تعليمات أسلوب الرد الخاصة (System Prompt)</label>
            <textarea
              className="textarea"
              value={form.custom_instructions}
              onChange={(e) => setForm({ ...form, custom_instructions: e.target.value })}
            />
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">رسالة الترحيب الافتراضية</label>
              <textarea
                className="textarea"
                style={{ minHeight: 72 }}
                value={form.welcome_message}
                onChange={(e) => setForm({ ...form, welcome_message: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field-label">رسالة عدم توفر معلومة / التحويل</label>
              <textarea
                className="textarea"
                style={{ minHeight: 72 }}
                value={form.fallback_message}
                onChange={(e) => setForm({ ...form, fallback_message: e.target.value })}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Handoff & Automation Controls */}
      <section className="card">
        <div className="card-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldAlert size={18} color="var(--amber)" />
            <div>
              <h2 className="card-title">قواعد التحويل البشري والوسائط المتعددة</h2>
              <p className="card-subtitle">تحكم متى يتوقف الرد الآلي وتُحوّل المحادثة لموظف</p>
            </div>
          </div>
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="field">
            <label className="field-label">كلمات مفتاحية تُفعّل التحويل لموظف بشري</label>
            <input
              className="input"
              value={form.handoff_keywords}
              onChange={(e) => setForm({ ...form, handoff_keywords: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
            <label className="switch">
              <input
                type="checkbox"
                checked={form.auto_handoff_negative_sentiment}
                onChange={(e) => setForm({ ...form, auto_handoff_negative_sentiment: e.target.checked })}
              />
              <span className="switch-track" />
              <span style={{ fontSize: '0.86rem' }}>تحويل تلقائي عند رصد شكوى أو غضب</span>
            </label>

            <label className="switch">
              <input
                type="checkbox"
                checked={form.comment_auto_reply_enabled}
                onChange={(e) => setForm({ ...form, comment_auto_reply_enabled: e.target.checked })}
              />
              <span className="switch-track" />
              <span style={{ fontSize: '0.86rem' }}>تفعيل الرد العام على التعليقات</span>
            </label>

            <label className="switch">
              <input
                type="checkbox"
                checked={form.comment_send_dm_enabled}
                onChange={(e) => setForm({ ...form, comment_send_dm_enabled: e.target.checked })}
              />
              <span className="switch-track" />
              <span style={{ fontSize: '0.86rem' }}>إرسال رسالة خاصة بعد التعليق</span>
            </label>

            <label className="switch">
              <input
                type="checkbox"
                checked={form.voice_transcription_enabled}
                onChange={(e) => setForm({ ...form, voice_transcription_enabled: e.target.checked })}
              />
              <span className="switch-track" />
              <span style={{ fontSize: '0.86rem' }}>تفريغ وفهم الرسائل الصوتية</span>
            </label>

            <label className="switch">
              <input
                type="checkbox"
                checked={form.image_analysis_enabled}
                onChange={(e) => setForm({ ...form, image_analysis_enabled: e.target.checked })}
              />
              <span className="switch-track" />
              <span style={{ fontSize: '0.86rem' }}>تحليل الصور ووصولات التحويل</span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 6 }}>
            <button
              id="save-settings-btn"
              className="btn btn-primary"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              <Save size={16} />
              <span>{saving ? 'جاري الحفظ...' : 'حفظ جميع الإعدادات'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
