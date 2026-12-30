import { MessageSquareReply, Plus, Trash2, Edit3, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { PLATFORM_META } from '../components/PlatformMeta';
import type { CommentRule, PlatformId } from '../types';

interface CommentsPageProps {
  notify: (msg: string) => void;
}

const EMPTY_FORM: Partial<CommentRule> = {
  name: '',
  platform: 'all',
  keywords: '',
  public_reply_template: 'تدلل عيوني 🤍 دزينالك كل التفاصيل بالخاص، جيك الرسائل!',
  send_private_dm: true,
  ai_private_dm: true,
  private_dm_template: '',
  active: true,
};

export function CommentsPage({ notify }: CommentsPageProps) {
  const [rules, setRules] = useState<CommentRule[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<CommentRule>>(EMPTY_FORM);

  const load = async () => {
    const res = await api.getCommentRules();
    setRules(res.rules);
  };

  useEffect(() => {
    void load();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (rule: CommentRule) => {
    setEditingId(rule.id);
    setForm(rule);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.name?.trim() || !form.public_reply_template?.trim()) return;
    if (editingId) {
      const res = await api.updateCommentRule(editingId, form);
      setRules(res.rules);
      notify('تم تحديث قاعدة التعليقات');
    } else {
      const res = await api.createCommentRule(form);
      setRules(res.rules);
      notify('تم إضافة قاعدة تعليقات جديدة');
    }
    setModalOpen(false);
  };

  const handleToggle = async (rule: CommentRule) => {
    const res = await api.updateCommentRule(rule.id, { active: !rule.active });
    setRules(res.rules);
    notify(rule.active ? 'تم إيقاف القاعدة مؤقتاً' : 'تم تفعيل القاعدة');
  };

  const handleDelete = async (id: number) => {
    const res = await api.deleteCommentRule(id);
    setRules(res.rules);
    notify('تم حذف القاعدة');
  };

  return (
    <div>
      <div className="info-banner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MessageSquareReply size={18} />
          <span>
            عندما يعلّق زبون على <strong>إنستغرام، فيسبوك، أو تيك توك</strong>، يقوم مُجيب تلقائياً بكتابة <strong>رد عام قصير</strong> تحت التعليق ويرسل له <strong>رسالة خاصة (DM) مفصّلة</strong> مبنية على قاعدتك المعرفية.
          </span>
        </div>
        <button id="add-comment-rule-btn" className="btn btn-primary btn-sm" onClick={openCreate}>
          <Plus size={15} />
          <span>إضافة قاعدة جديدة</span>
        </button>
      </div>

      <div className="cards-grid-2">
        {rules.map((rule) => (
          <article className="card" key={rule.id}>
            <div className="card-header">
              <div>
                <h2 className="card-title">{rule.name}</h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  {rule.platform === 'all' ? (
                    <span className="badge badge-brand">كل منصات التعليقات</span>
                  ) : (
                    <span className={`platform-chip ${rule.platform}`}>
                      {PLATFORM_META[rule.platform as PlatformId]?.label || rule.platform}
                    </span>
                  )}
                  <span className="badge badge-gray tabular">{rule.triggers_count} تفعيل</span>
                </div>
              </div>
              <label className="switch" title={rule.active ? 'مفعّلة' : 'موقوفة'}>
                <input
                  type="checkbox"
                  checked={rule.active}
                  onChange={() => void handleToggle(rule)}
                />
                <span className="switch-track" />
              </label>
            </div>

            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div className="field-label" style={{ marginBottom: 4 }}>الكلمات المفتاحية:</div>
                {rule.keywords ? (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                    {rule.keywords.split(',').map((kw) => kw.trim()).filter(Boolean).map((kw) => (
                      <span key={kw} className="badge badge-gray">{kw}</span>
                    ))}
                  </div>
                ) : (
                  <span className="field-hint">تعمل على جميع التعليقات كقاعدة افتراضية</span>
                )}
              </div>

              <div className="trace-item">
                <span className="trace-label">1. الرد العام على التعليق</span>
                <span style={{ fontSize: '0.86rem' }}>{rule.public_reply_template}</span>
              </div>

              {rule.send_private_dm && (
                <div className="trace-item" style={{ background: 'var(--brand-soft)', borderColor: 'var(--brand-border)' }}>
                  <span className="trace-label" style={{ color: 'var(--brand)' }}>
                    2. الرسالة الخاصة (DM) التلقائية — {rule.ai_private_dm ? 'مخصّصة بالذكاء الاصطناعي' : 'قالب ثابت'}
                  </span>
                  <span style={{ fontSize: '0.85rem', color: '#0b4f43' }}>
                    {rule.private_dm_template || 'يولّد الذكاء الاصطناعي رداً مفصلاً باللهجة العراقية حسب سؤال العميل والقاعدة المعرفية.'}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 4 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => openEdit(rule)}>
                  <Edit3 size={14} />
                  <span>تعديل</span>
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => void handleDelete(rule.id)}>
                  <Trash2 size={14} />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <strong>{editingId ? 'تعديل قاعدة التعليقات' : 'إضافة قاعدة تعليقات جديدة'}</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label">اسم القاعدة</label>
                  <input
                    className="input"
                    placeholder="مثال: استفسارات السعر"
                    value={form.name || ''}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label className="field-label">المنصة</label>
                  <select
                    className="select"
                    value={form.platform || 'all'}
                    onChange={(e) => setForm({ ...form, platform: e.target.value as PlatformId | 'all' })}
                  >
                    <option value="all">الكل (إنستغرام + فيسبوك + تيك توك)</option>
                    <option value="instagram">إنستغرام</option>
                    <option value="facebook">فيسبوك</option>
                    <option value="tiktok">تيك توك</option>
                  </select>
                </div>
              </div>

              <div className="field">
                <label className="field-label">الكلمات المفتاحية (افصل بفاصلة)</label>
                <input
                  className="input"
                  placeholder="سعر, بيش, شكد, تفاصيل (اتركها فارغة للتطبيق على الكل)"
                  value={form.keywords || ''}
                  onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label">نص الرد العام الظاهر تحت التعليق</label>
                <textarea
                  className="textarea"
                  value={form.public_reply_template || ''}
                  onChange={(e) => setForm({ ...form, public_reply_template: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                <label className="switch">
                  <input
                    type="checkbox"
                    checked={Boolean(form.send_private_dm)}
                    onChange={(e) => setForm({ ...form, send_private_dm: e.target.checked })}
                  />
                  <span className="switch-track" />
                  <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>إرسال رسالة خاصة (DM) تلقائياً</span>
                </label>

                <label className="switch">
                  <input
                    type="checkbox"
                    checked={Boolean(form.ai_private_dm)}
                    onChange={(e) => setForm({ ...form, ai_private_dm: e.target.checked })}
                  />
                  <span className="switch-track" />
                  <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>تخصيص الخاص بالذكاء الاصطناعي</span>
                </label>
              </div>

              {form.send_private_dm && (
                <div className="field">
                  <label className="field-label">
                    {form.ai_private_dm ? 'مقدمة اختيارية للرسالة الخاصة الذكية' : 'نص الرسالة الخاصة الثابت'}
                  </label>
                  <textarea
                    className="textarea"
                    placeholder="هلا بيك عيوني بخصوص تعليقك..."
                    value={form.private_dm_template || ''}
                    onChange={(e) => setForm({ ...form, private_dm_template: e.target.value })}
                  />
                </div>
              )}
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                إلغاء
              </button>
              <button className="btn btn-primary" onClick={() => void handleSave()}>
                حفظ القاعدة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
