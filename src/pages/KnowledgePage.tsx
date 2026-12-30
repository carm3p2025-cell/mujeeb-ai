import { BookOpen, Edit3, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { CATEGORY_LABELS } from '../components/PlatformMeta';
import type { KnowledgeCategory, KnowledgeItem } from '../types';

interface KnowledgePageProps {
  notify: (msg: string) => void;
}

const EMPTY_ITEM: Partial<KnowledgeItem> = {
  title: '',
  category: 'product',
  content: '',
  keywords: '',
  price: '',
  active: true,
};

export function KnowledgePage({ notify }: KnowledgePageProps) {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [testQuery, setTestQuery] = useState('');
  const [testMatches, setTestMatches] = useState<Array<{ item: KnowledgeItem; score: number }> | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<Partial<KnowledgeItem>>(EMPTY_ITEM);

  const load = async () => {
    const res = await api.getKnowledge();
    setItems(res.items);
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = categoryFilter === 'all' ? items : items.filter((i) => i.category === categoryFilter);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_ITEM);
    setModalOpen(true);
  };

  const openEdit = (item: KnowledgeItem) => {
    setEditingId(item.id);
    setForm(item);
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.title?.trim() || !form.content?.trim()) return;
    if (editingId) {
      const res = await api.updateKnowledge(editingId, form);
      setItems(res.items);
      notify('تم تحديث المعلومة في القاعدة المعرفية');
    } else {
      const res = await api.createKnowledge(form);
      setItems(res.items);
      notify('تمت إضافة المعلومة وتحديث ذاكرة الذكاء');
    }
    setModalOpen(false);
  };

  const handleDelete = async (id: number) => {
    const res = await api.deleteKnowledge(id);
    setItems(res.items);
    notify('تم حذف العنصر من القاعدة المعرفية');
  };

  const handleTest = async () => {
    if (!testQuery.trim()) return;
    const res = await api.testKnowledge(testQuery);
    setTestMatches(res.matches);
  };

  return (
    <div>
      {/* Live RAG Tester */}
      <section className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div>
            <h2 className="card-title">اختبار بحث القاعدة المعرفية (RAG)</h2>
            <p className="card-subtitle">جرّب أي سؤال باللهجة العراقية لتشوف شنو المعلومات اللي يسترجعها مُجيب قبل ما يجاوب</p>
          </div>
          <Sparkles size={18} color="var(--brand)" />
        </div>
        <div className="card-body">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <input
              id="kb-test-input"
              className="input"
              style={{ flex: 1, minWidth: 220 }}
              placeholder="مثال: بيش التوصيل للبصرة وأكدر أدفع بزين كاش؟"
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleTest()}
            />
            <button id="kb-test-btn" className="btn btn-soft" onClick={() => void handleTest()}>
              <Search size={15} />
              <span>اختبار الاسترجاع</span>
            </button>
            <button id="kb-add-btn" className="btn btn-primary" onClick={openCreate}>
              <Plus size={16} />
              <span>إضافة منتج / معلومة</span>
            </button>
          </div>

          {testMatches && (
            <div style={{ marginTop: 12 }}>
              {testMatches.length === 0 ? (
                <div className="field-hint">ما لگينا عناصر مطابقة مباشرة — تگدر تضيف معلومة جديدة أو كلمات مفتاحية إضافية.</div>
              ) : (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {testMatches.map((m) => (
                    <span key={m.item.id} className="badge badge-brand">
                      {m.item.title} • تطابق {m.score}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Filter bar */}
      <div className="filter-pills" style={{ marginBottom: 14 }}>
        {[
          { id: 'all', label: `الكل (${items.length})` },
          ...Object.entries(CATEGORY_LABELS).map(([k, v]) => ({
            id: k,
            label: `${v} (${items.filter((i) => i.category === k).length})`,
          })),
        ].map((f) => (
          <button
            key={f.id}
            className={`filter-pill ${categoryFilter === f.id ? 'active' : ''}`}
            onClick={() => setCategoryFilter(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Knowledge Cards */}
      <div className="cards-grid-2">
        {filtered.map((item) => (
          <article className="card" key={item.id}>
            <div className="card-header">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <BookOpen size={16} color="var(--brand)" />
                  <h3 className="card-title">{item.title}</h3>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6 }}>
                  <span className="badge badge-blue">{CATEGORY_LABELS[item.category] || item.category}</span>
                  {item.price && <span className="badge badge-brand tabular">{item.price}</span>}
                  {!item.active && <span className="badge badge-gray">معطّل</span>}
                </div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={item.active}
                  onChange={async () => {
                    const res = await api.updateKnowledge(item.id, { active: !item.active });
                    setItems(res.items);
                    notify(item.active ? 'تم تعطيل المعلومة مؤقتاً' : 'تم تفعيل المعلومة');
                  }}
                />
                <span className="switch-track" />
              </label>
            </div>
            <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.65 }}>
                {item.content}
              </p>
              {item.keywords && (
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {item.keywords.split(',').map((kw) => kw.trim()).filter(Boolean).map((kw) => (
                    <span key={kw} className="badge badge-gray">{kw}</span>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                <button className="btn btn-secondary btn-sm" onClick={() => openEdit(item)}>
                  <Edit3 size={14} />
                  <span>تعديل</span>
                </button>
                <button className="btn btn-danger btn-sm" onClick={() => void handleDelete(item.id)}>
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
              <strong>{editingId ? 'تعديل عنصر معرفي' : 'إضافة منتج أو سياسة أو سؤال متكرر'}</strong>
              <button className="btn btn-ghost btn-icon" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label">العنوان</label>
                <input
                  className="input"
                  placeholder="مثال: سعر ومواصفات المنتج أو سياسة التوصيل"
                  value={form.title || ''}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className="form-grid-2">
                <div className="field">
                  <label className="field-label">التصنيف</label>
                  <select
                    className="select"
                    value={form.category || 'product'}
                    onChange={(e) => setForm({ ...form, category: e.target.value as KnowledgeCategory })}
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label className="field-label">السعر (اختياري)</label>
                  <input
                    className="input"
                    placeholder="مثال: 25,000 د.ع"
                    value={form.price || ''}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                  />
                </div>
              </div>

              <div className="field">
                <label className="field-label">التفاصيل الكاملة التي سيعتمد عليها الذكاء الاصطناعي</label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 120 }}
                  placeholder="اكتب كل التفاصيل المهمة: السعر، الألوان، التوفر، الضمان، الملاحظات..."
                  value={form.content || ''}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              </div>

              <div className="field">
                <label className="field-label">كلمات مفتاحية مساعدة باللهجة العراقية أو الفصحى</label>
                <input
                  className="input"
                  placeholder="بيش, شكد, توصيل, بغداد, محافظات, متوفر..."
                  value={form.keywords || ''}
                  onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={() => setModalOpen(false)}>
                إلغاء
              </button>
              <button className="btn btn-primary" onClick={() => void handleSave()}>
                حفظ في القاعدة المعرفية
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
