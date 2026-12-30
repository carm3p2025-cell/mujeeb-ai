import {
  AlertTriangle,
  Bot,
  Image as ImageIcon,
  Inbox,
  Mic,
  Send,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { api } from '../api';
import { PLATFORM_META } from '../components/PlatformMeta';
import type {
  AIResult,
  ConversationChannelType,
  MessageMediaType,
  PageId,
  PlatformId,
} from '../types';

interface SimulatorPageProps {
  onOpenConversation: (page: PageId, conversationId?: number) => void;
  notify: (msg: string) => void;
}

const QUICK_SCENARIOS = [
  {
    label: 'سؤال سعر وتوصيل للبصرة',
    platform: 'whatsapp' as PlatformId,
    channelType: 'dm' as ConversationChannelType,
    mediaType: 'text' as MessageMediaType,
    text: 'السلام عليكم، الباقة الذهبية بيش وأكو توصيل للبصرة؟ وشكد ياخذ وقت؟',
    mediaNote: '',
  },
  {
    label: 'تعليق إنستغرام (عام + خاص)',
    platform: 'instagram' as PlatformId,
    channelType: 'comment' as ConversationChannelType,
    mediaType: 'text' as MessageMediaType,
    text: 'بيش السعر وأكو توصيل للكرادة؟',
    mediaNote: '',
  },
  {
    label: 'صورة وصل تحويل زين كاش',
    platform: 'whatsapp' as PlatformId,
    channelType: 'dm' as ConversationChannelType,
    mediaType: 'image' as MessageMediaType,
    text: 'أخوية حولت المبلغ على زين كاش وهذا الوصل',
    mediaNote: 'وصل تحويل زين كاش بقيمة 50,000 د.ع',
  },
  {
    label: 'رسالة صوتية عراقية',
    platform: 'telegram' as PlatformId,
    channelType: 'dm' as ConversationChannelType,
    mediaType: 'audio' as MessageMediaType,
    text: 'رسالة صوتية (0:08)',
    mediaNote: 'بلا زحمة وين مكانكم ويمتى تفتحون وشلون احجز موعد مسائي؟',
  },
  {
    label: 'شكوى تأخير (تحويل بشري)',
    platform: 'facebook' as PlatformId,
    channelType: 'dm' as ConversationChannelType,
    mediaType: 'text' as MessageMediaType,
    text: 'صار 4 أيام طالب والأوردر ما وصل والمندوب ما يرد! أريد أحجي ويا موظف فوراً',
    mediaNote: '',
  },
];

export function SimulatorPage({ onOpenConversation, notify }: SimulatorPageProps) {
  const [platform, setPlatform] = useState<PlatformId>('instagram');
  const [channelType, setChannelType] = useState<ConversationChannelType>('comment');
  const [mediaType, setMediaType] = useState<MessageMediaType>('text');
  const [customerName, setCustomerName] = useState('علي العراقي');
  const [messageText, setMessageText] = useState('بيش السعر وأكو توصيل للكرادة؟');
  const [mediaNote, setMediaNote] = useState('');
  const [mediaBase64, setMediaBase64] = useState<string | undefined>();
  const [mediaMimeType, setMediaMimeType] = useState<string | undefined>();
  const [uploadedName, setUploadedName] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIResult | null>(null);
  const [savedConvId, setSavedConvId] = useState<number | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedName(file.name);
    setMediaMimeType(file.type);
    if (file.type.startsWith('image/')) setMediaType('image');
    else if (file.type.startsWith('audio/')) setMediaType('audio');

    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const base64 = str.includes(',') ? str.split(',')[1] : str;
      setMediaBase64(base64);
    };
    reader.readAsDataURL(file);
  };

  const runTest = async (saveToInbox = false) => {
    setLoading(true);
    setSavedConvId(null);
    try {
      const res = await api.simulateAI({
        platform,
        channelType,
        customerName,
        messageText,
        mediaType,
        mediaBase64,
        mediaMimeType,
        mediaNote,
        saveToInbox,
      });
      setResult(res.result);
      if (res.conversationId) {
        setSavedConvId(res.conversationId);
        notify('تم حفظ المحاكاة داخل صندوق الرسائل الموحّد!');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sim-layout">
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">محاكي الردود الذكية المباشر</h2>
            <p className="card-subtitle">اختبر رسائل نصية، تعليقات، صور، أو بصمات صوتية باللهجة العراقية وشوف قرار الذكاء فوراً</p>
          </div>
          <Sparkles size={18} color="var(--brand)" />
        </div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div className="field-label" style={{ marginBottom: 6 }}>سيناريوهات سريعة للتجربة:</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {QUICK_SCENARIOS.map((sc) => (
                <button
                  key={sc.label}
                  className="filter-pill"
                  onClick={() => {
                    setPlatform(sc.platform);
                    setChannelType(sc.channelType);
                    setMediaType(sc.mediaType);
                    setMessageText(sc.text);
                    setMediaNote(sc.mediaNote);
                  }}
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">المنصة</label>
              <select
                className="select"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
              >
                {Object.entries(PLATFORM_META).map(([id, meta]) => (
                  <option key={id} value={id}>{meta.label}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field-label">نوع القناة</label>
              <select
                className="select"
                value={channelType}
                onChange={(e) => setChannelType(e.target.value as ConversationChannelType)}
              >
                <option value="dm">رسالة خاصة (DM)</option>
                <option value="comment">تعليق عام (رد عام + خاص)</option>
              </select>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label className="field-label">اسم العميل</label>
              <input
                className="input"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label">نوع المحتوى</label>
              <select
                className="select"
                value={mediaType}
                onChange={(e) => setMediaType(e.target.value as MessageMediaType)}
              >
                <option value="text">نص</option>
                <option value="image">صورة (منتج أو وصل تحويل)</option>
                <option value="audio">رسالة صوتية</option>
              </select>
            </div>
          </div>

          <div className="field">
            <label className="field-label">نص رسالة / تعليق العميل</label>
            <textarea
              id="sim-message-input"
              className="textarea"
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="اكتب رسالة الزبون هنا..."
            />
          </div>

          {mediaType !== 'text' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 12, background: 'var(--bg)', borderRadius: 12, border: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', fontWeight: 600 }}>
                  {mediaType === 'audio' ? <Mic size={16} color="var(--brand)" /> : <ImageIcon size={16} color="var(--brand)" />}
                  <span>{mediaType === 'audio' ? 'رفع ملف صوتي حقيقي أو كتابة التفريغ التجريبي' : 'رفع صورة حقيقية أو وصف الصورة للمحاكاة'}</span>
                </span>
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={14} />
                  <span>{uploadedName || 'اختيار ملف'}</span>
                  <input
                    type="file"
                    accept={mediaType === 'audio' ? 'audio/*' : 'image/*'}
                    hidden
                    onChange={handleFileChange}
                  />
                </label>
              </div>
              <input
                className="input"
                placeholder={
                  mediaType === 'audio'
                    ? 'تفريغ تجريبي للصوت (يُستخدم بوضع المحاكاة بدون API Key)...'
                    : 'وصف تجريبي للصورة (مثل: وصل تحويل زين كاش)...'
                }
                value={mediaNote}
                onChange={(e) => setMediaNote(e.target.value)}
              />
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              id="sim-run-btn"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => void runTest(false)}
            >
              <Send size={15} />
              <span>{loading ? 'جاري التحليل وتوليد الرد...' : 'اختبار الرد الذكي'}</span>
            </button>
            <button
              className="btn btn-soft"
              disabled={loading}
              onClick={() => void runTest(true)}
            >
              <Inbox size={15} />
              <span>تشغيل وحفظ داخل صندوق الرسائل</span>
            </button>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">نتيجة الرد والتحليل الداخلي (AI Trace)</h2>
            <p className="card-subtitle">شفافية كاملة لسبب اختيار الرد أو قرار التحويل البشري</p>
          </div>
          <Bot size={18} color="var(--brand)" />
        </div>
        <div className="card-body">
          {!result ? (
            <div className="empty-state">
              <Sparkles size={30} />
              <span>اضغط على «اختبار الرد الذكي» لعرض رد مُجيب باللهجة العراقية وتفاصيل القرار.</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {result.needsHandoff && (
                <div className="warning-banner">
                  <AlertTriangle size={16} />
                  <span>
                    <strong>قرار تحويل لموظف بشري:</strong> {result.handoffReason}
                  </span>
                </div>
              )}

              {result.transcript && (
                <div className="trace-item">
                  <span className="trace-label">
                    {mediaType === 'audio' ? 'تفريغ الرسالة الصوتية' : 'تحليل محتوى الصورة'}
                  </span>
                  <span style={{ fontSize: '0.86rem' }}>{result.transcript}</span>
                </div>
              )}

              {channelType === 'comment' && result.publicCommentReply && (
                <div className="trace-item" style={{ background: 'var(--blue-soft)', borderColor: '#bae6fd' }}>
                  <span className="trace-label" style={{ color: 'var(--blue)' }}>
                    1) الرد العام تحت التعليق
                  </span>
                  <span style={{ fontSize: '0.9rem', fontWeight: 500, color: '#0c4a6e', whiteSpace: 'pre-wrap' }}>
                    {result.publicCommentReply}
                  </span>
                </div>
              )}

              <div className="trace-item" style={{ background: 'var(--brand-soft)', borderColor: 'var(--brand-border)' }}>
                <span className="trace-label" style={{ color: 'var(--brand)' }}>
                  {channelType === 'comment' ? '2) الرسالة الخاصة (DM) التلقائية' : 'الرد المرسل للعميل'}
                </span>
                <span style={{ fontSize: '0.92rem', lineHeight: 1.65, color: '#0a4a3f', whiteSpace: 'pre-wrap' }}>
                  {result.privateDmReply || result.reply}
                </span>
              </div>

              <div className="form-grid-2">
                <div className="trace-item">
                  <span className="trace-label">نية العميل المكتشفة</span>
                  <span className="trace-val">{result.intent}</span>
                </div>
                <div className="trace-item">
                  <span className="trace-label">المشاعر / مستوى الثقة</span>
                  <span className="trace-val">
                    {result.sentiment === 'positive' ? 'إيجابية' : result.sentiment === 'negative' ? 'سلبية / شكوى' : 'محايدة'} • {Math.round(result.confidence * 100)}%
                  </span>
                </div>
              </div>

              <div className="trace-item">
                <span className="trace-label">المزوّد المستخدم</span>
                <span className="trace-val">{result.providerUsed}</span>
              </div>

              <div className="trace-item">
                <span className="trace-label">المصادر المسترجعة من القاعدة المعرفية</span>
                {result.matchedKnowledge.length === 0 ? (
                  <span className="field-hint">لا توجد عناصر مطابقة مباشرة</span>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                    {result.matchedKnowledge.map((k) => (
                      <span key={k.id} className="badge badge-brand">
                        {k.title} ({k.score})
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {savedConvId && (
                <button
                  className="btn btn-secondary"
                  onClick={() => onOpenConversation('inbox', savedConvId)}
                >
                  عرض المحادثة داخل صندوق الرسائل
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
