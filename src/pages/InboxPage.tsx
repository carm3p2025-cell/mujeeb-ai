import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Image as ImageIcon,
  Mic,
  Search,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api';
import { PLATFORM_META, PlatformGlyph, formatRelativeTime } from '../components/PlatformMeta';
import type { Conversation, Message } from '../types';

interface InboxPageProps {
  initialConversationId?: number;
  onChanged: () => void;
  notify: (msg: string) => void;
}

export function InboxPage({ initialConversationId, onChanged, notify }: InboxPageProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(initialConversationId ?? null);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [platformFilter, setPlatformFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyText, setReplyText] = useState('');
  const [sendAsPublicComment, setSendAsPublicComment] = useState(false);
  const [sending, setSending] = useState(false);
  const [suggesting, setSuggesting] = useState(false);

  const loadList = async () => {
    const res = await api.getConversations({
      platform: platformFilter,
      status: statusFilter,
      channelType: typeFilter,
      q: searchQuery,
    });
    setConversations(res.conversations);
    if (!selectedId && res.conversations.length > 0) {
      setSelectedId(res.conversations[0].id);
    }
  };

  const loadThread = async (id: number) => {
    const res = await api.getConversation(id);
    setActiveConv(res.conversation);
    setMessages(res.messages);
    if (res.conversation.unread_count > 0) {
      await api.updateConversation(id, { unread_count: 0 });
      onChanged();
    }
  };

  useEffect(() => {
    void loadList();
  }, [platformFilter, statusFilter, typeFilter, searchQuery]);

  useEffect(() => {
    if (initialConversationId) setSelectedId(initialConversationId);
  }, [initialConversationId]);

  useEffect(() => {
    if (selectedId) {
      void loadThread(selectedId);
      setSendAsPublicComment(false);
    }
  }, [selectedId]);

  const handleToggleMode = async (nextStatus: 'ai_active' | 'human_handoff' | 'resolved') => {
    if (!activeConv) return;
    const res = await api.updateConversation(activeConv.id, { status: nextStatus });
    setActiveConv(res.conversation);
    setMessages(res.messages);
    await loadList();
    onChanged();
    notify(
      nextStatus === 'human_handoff'
        ? 'تم التحويل للموظف وإيقاف الرد الآلي لهذه المحادثة'
        : nextStatus === 'resolved'
          ? 'تم إغلاق المحادثة بنجاح'
          : 'تم إعادة تفعيل الرد الآلي بالذكاء الاصطناعي'
    );
  };

  const handleSendReply = async () => {
    if (!activeConv || !replyText.trim()) return;
    setSending(true);
    try {
      const res = await api.replyConversation(activeConv.id, replyText, sendAsPublicComment);
      setMessages(res.messages);
      setReplyText('');
      await loadList();
      onChanged();
      notify(res.delivery.detail || 'تم إرسال الرد بنجاح');
    } finally {
      setSending(false);
    }
  };

  const handleSuggest = async () => {
    if (!activeConv) return;
    setSuggesting(true);
    try {
      const res = await api.suggestReply(activeConv.id);
      setReplyText(res.suggestion);
      notify(`تم توليد اقتراح باللهجة العراقية (${res.intent})`);
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <div className="inbox-layout">
      {/* Conversations List */}
      <section className="card inbox-list-panel">
        <div className="inbox-filters">
          <div style={{ position: 'relative' }}>
            <Search
              size={15}
              color="var(--text-muted)"
              style={{ position: 'absolute', insetInlineStart: 10, top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              id="inbox-search"
              className="input"
              style={{ paddingInlineStart: 32, paddingBlock: 7, fontSize: '0.84rem' }}
              placeholder="ابحث بالاسم، الموضوع أو نص الرسالة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="filter-pills">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'human_handoff', label: 'بانتظار موظف' },
              { id: 'ai_active', label: 'رد آلي' },
              { id: 'resolved', label: 'مغلقة' },
            ].map((s) => (
              <button
                key={s.id}
                className={`filter-pill ${statusFilter === s.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <select
              className="select"
              style={{ paddingBlock: 6, fontSize: '0.8rem' }}
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value)}
            >
              <option value="all">كل المنصات</option>
              <option value="whatsapp">واتساب</option>
              <option value="instagram">إنستغرام</option>
              <option value="facebook">فيسبوك</option>
              <option value="telegram">تيليجرام</option>
              <option value="tiktok">تيك توك</option>
            </select>
            <select
              className="select"
              style={{ paddingBlock: 6, fontSize: '0.8rem' }}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">رسائل + تعليقات</option>
              <option value="dm">رسائل خاصة DM</option>
              <option value="comment">تعليقات عامة</option>
            </select>
          </div>
        </div>

        <div className="conv-list">
          {conversations.length === 0 ? (
            <div className="empty-state">
              <span>لا توجد محادثات مطابقة للتصفية الحالية.</span>
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = conv.id === selectedId;
              return (
                <button
                  key={conv.id}
                  className={`conv-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedId(conv.id)}
                >
                  <div className={`platform-avatar ${conv.platform}`}>
                    <PlatformGlyph platform={conv.platform} size={17} />
                  </div>
                  <div className="conv-item-body">
                    <div className="conv-item-top">
                      <span className="conv-name">{conv.customer_name}</span>
                      <span className="conv-time">{formatRelativeTime(conv.last_message_at)}</span>
                    </div>
                    <div className="conv-preview">{conv.last_message_preview}</div>
                    <div className="conv-tags">
                      {conv.status === 'human_handoff' && (
                        <span className="badge badge-amber">تحويل لموظف</span>
                      )}
                      {conv.status === 'ai_active' && (
                        <span className="badge badge-brand">AI نشط</span>
                      )}
                      {conv.status === 'resolved' && (
                        <span className="badge badge-gray">مغلقة</span>
                      )}
                      {conv.channel_type === 'comment' && (
                        <span className="badge badge-blue">تعليق</span>
                      )}
                      {conv.unread_count > 0 && (
                        <span className="unread-dot" style={{ marginInlineStart: 'auto' }}>
                          {conv.unread_count}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Active Chat Thread */}
      <section className="card chat-panel">
        {!activeConv ? (
          <div className="empty-state" style={{ margin: 'auto' }}>
            <Bot size={36} />
            <strong>اختر محادثة من القائمة لعرضها والرد عليها</strong>
          </div>
        ) : (
          <>
            <div className="chat-header">
              <div className="chat-header-info">
                <div className={`platform-avatar ${activeConv.platform}`}>
                  <PlatformGlyph platform={activeConv.platform} size={18} />
                </div>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.98rem' }}>{activeConv.customer_name}</strong>
                    <span className={`platform-chip ${activeConv.platform}`}>
                      {PLATFORM_META[activeConv.platform].label}
                    </span>
                    {activeConv.channel_type === 'comment' && (
                      <span className="badge badge-blue">تعليق على منشور</span>
                    )}
                    {activeConv.intent && (
                      <span className="badge badge-gray">{activeConv.intent}</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
                    <bdi dir="ltr">{activeConv.customer_handle || activeConv.external_user_id}</bdi>
                    {activeConv.post_title ? ` • ${activeConv.post_title}` : ''}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                {activeConv.status !== 'human_handoff' ? (
                  <button
                    className="btn btn-amber btn-sm"
                    onClick={() => void handleToggleMode('human_handoff')}
                  >
                    <UserCheck size={14} />
                    <span>إيقاف الذكاء واستلام المحادثة</span>
                  </button>
                ) : (
                  <button
                    className="btn btn-soft btn-sm"
                    onClick={() => void handleToggleMode('ai_active')}
                  >
                    <Bot size={14} />
                    <span>إعادة تفعيل الرد الآلي</span>
                  </button>
                )}
                {activeConv.status !== 'resolved' && (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleToggleMode('resolved')}
                  >
                    <CheckCircle2 size={14} />
                    <span>إغلاق</span>
                  </button>
                )}
              </div>
            </div>

            {activeConv.status === 'human_handoff' && (
              <div style={{ padding: '10px 16px 0' }}>
                <div className="warning-banner">
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>الرد الآلي متوقف لهذه المحادثة:</strong>{' '}
                    {activeConv.handoff_reason || 'بانتظار رد الموظف البشري.'}
                  </span>
                </div>
              </div>
            )}

            <div className="chat-messages">
              {messages.map((m) => {
                if (m.sender === 'system') {
                  return (
                    <div key={m.id} className="msg-row system">
                      <div className="msg-bubble">{m.content}</div>
                    </div>
                  );
                }

                const isInbound = m.direction === 'inbound';
                const bubbleClass = isInbound
                  ? ''
                  : m.is_public_comment_reply
                    ? 'public-comment'
                    : m.sender === 'human'
                      ? 'human'
                      : 'ai';

                return (
                  <div key={m.id} className={`msg-row ${isInbound ? 'inbound' : 'outbound'}`}>
                    <div className={`msg-bubble ${bubbleClass}`}>
                      {m.media_type === 'audio' && (
                        <div className="media-box">
                          <Mic size={16} color="var(--brand)" />
                          <div className="audio-bars">
                            {[8, 16, 12, 20, 9, 14, 18, 10, 15, 7, 13].map((hh, i) => (
                              <span key={i} style={{ height: hh }} />
                            ))}
                          </div>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            رسالة صوتية
                          </span>
                        </div>
                      )}
                      {m.media_type === 'image' && (
                        <div className="media-box">
                          <ImageIcon size={16} color="var(--brand)" />
                          <span style={{ fontSize: '0.79rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            صورة مرفقة من العميل
                          </span>
                        </div>
                      )}
                      {m.is_public_comment_reply && (
                        <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: 4 }}>
                          رد عام ظاهر تحت التعليق:
                        </div>
                      )}
                      <div>{m.content}</div>
                      {m.media_transcript && (
                        <div className="transcript-box">
                          <strong>{m.media_type === 'audio' ? 'تفريغ الصوت بالذكاء:' : 'تحليل الصورة:'}</strong>{' '}
                          {m.media_transcript}
                        </div>
                      )}
                    </div>
                    <div className="msg-meta">
                      <span>
                        {m.sender === 'customer'
                          ? activeConv.customer_name
                          : m.sender === 'human'
                            ? 'رد الموظف'
                            : m.is_public_comment_reply
                              ? 'رد مُجيب (عام)'
                              : 'رد مُجيب (خاص)'}
                      </span>
                      {m.ai_confidence != null && m.sender === 'ai' && (
                        <span>ثقة {Math.round(m.ai_confidence * 100)}%</span>
                      )}
                      <span>{formatRelativeTime(m.created_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="chat-composer">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    className="btn btn-soft btn-sm"
                    disabled={suggesting}
                    onClick={() => void handleSuggest()}
                  >
                    <Sparkles size={14} />
                    <span>{suggesting ? 'جاري التوليد...' : 'اقتراح رد ذكي'}</span>
                  </button>
                  {activeConv.channel_type === 'comment' && (
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={sendAsPublicComment}
                        onChange={(e) => setSendAsPublicComment(e.target.checked)}
                      />
                      <span>إرسال كرد عام على التعليق (بدل الخاص)</span>
                    </label>
                  )}
                </div>
                <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  {activeConv.ai_enabled ? 'الذكاء الاصطناعي مفعّل لهذه المحادثة' : 'أنت تتحكم بالمحادثة يدوياً'}
                </span>
              </div>

              <div className="composer-row">
                <textarea
                  id="inbox-reply-input"
                  className="textarea"
                  style={{ minHeight: 46, maxHeight: 130 }}
                  rows={2}
                  placeholder="اكتب ردك باللهجة العراقية أو اضغط (اقتراح رد ذكي)..."
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply();
                    }
                  }}
                />
                <button
                  id="inbox-send-btn"
                  className="btn btn-primary"
                  style={{ height: 46, paddingInline: 18 }}
                  disabled={sending || !replyText.trim()}
                  onClick={() => void handleSendReply()}
                >
                  <Send size={16} />
                  <span>{sending ? 'إرسال...' : 'إرسال'}</span>
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
