import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Clock,
  MessageCircle,
  MessageSquareReply,
  Sparkles,
} from 'lucide-react';
import { PLATFORM_META, PlatformGlyph, formatRelativeTime } from '../components/PlatformMeta';
import type { OverviewData, PageId } from '../types';

interface OverviewPageProps {
  data: OverviewData;
  onNavigate: (page: PageId, conversationId?: number) => void;
}

function DailyActivityChart({ metrics }: { metrics: OverviewData['dailyMetrics'] }) {
  if (metrics.length === 0) return null;
  const maxVal = Math.max(...metrics.map((m) => m.total_messages), 10);
  const w = 680;
  const h = 210;
  const padX = 28;
  const padTop = 20;
  const padBottom = 36;
  const usableW = w - padX * 2;
  const usableH = h - padTop - padBottom;
  const groupW = usableW / metrics.length;
  const barW = Math.min(24, groupW * 0.34);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: '100%' }} role="img" aria-label="تقرير الرسائل اليومي">
      {[0, 0.25, 0.5, 0.75, 1].map((t) => {
        const y = padTop + usableH * (1 - t);
        const val = Math.round(maxVal * t);
        return (
          <g key={t}>
            <line x1={padX} y1={y} x2={w - padX} y2={y} stroke="#e5ebe8" strokeWidth="1" strokeDasharray={t === 0 ? undefined : '4 4'} />
            <text x={w - 22} y={y + 4} fontSize="10" fill="#6f827c" textAnchor="start">
              {val}
            </text>
          </g>
        );
      })}
      {metrics.map((m, idx) => {
        const cx = padX + idx * groupW + groupW / 2;
        const aiH = (m.ai_replies / maxVal) * usableH;
        const hoH = (m.human_handoffs / maxVal) * usableH;
        const dayLabel = m.date.slice(5);
        return (
          <g key={m.date}>
            <rect
              x={cx - barW - 2}
              y={padTop + usableH - aiH}
              width={barW}
              height={Math.max(aiH, 2)}
              rx={5}
              fill="#0b6e5d"
            >
              <title>{`${m.date}: ${m.ai_replies} رد ذكي`}</title>
            </rect>
            <rect
              x={cx + 2}
              y={padTop + usableH - hoH}
              width={barW}
              height={Math.max(hoH, 2)}
              rx={5}
              fill="#d97706"
            >
              <title>{`${m.date}: ${m.human_handoffs} تحويل لموظف`}</title>
            </rect>
            <text x={cx} y={h - 12} fontSize="11" fill="#485b55" textAnchor="middle">
              {dayLabel}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function OverviewPage({ data, onNavigate }: OverviewPageProps) {
  const { kpis, dailyMetrics, platforms, topIntents, handoffQueue, webhookLogs, aiStatus } = data;
  const totalPlatformMsgs = Math.max(
    platforms.reduce((sum, p) => sum + p.messages_received, 0),
    1
  );

  return (
    <div>
      {aiStatus.activeProvider === 'simulator' && (
        <div className="info-banner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={18} />
            <span>
              يعمل النظام حالياً بـ <strong>وضع المحاكاة الذكي (باللهجة العراقية)</strong> لتجربة كل الميزات فوراً. تگدر تضيف مفتاح Gemini أو OpenAI بأي وقت من صفحة الإعدادات.
            </span>
          </div>
          <button className="btn btn-soft btn-sm" onClick={() => onNavigate('settings')}>
            إعداد مفتاح الذكاء
          </button>
        </div>
      )}

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-top">
            <span>إجمالي الرسائل (آخر 7 أيام)</span>
            <span className="kpi-icon-wrap brand"><MessageCircle size={17} /></span>
          </div>
          <div className="kpi-value">{kpis.totalMessages.toLocaleString('en-US')}</div>
          <div className="kpi-foot">
            <span className="badge badge-brand">{kpis.aiReplies} رد آلي</span>
            <span>عبر 5 منصات</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>نسبة الحل التلقائي بالذكاء</span>
            <span className="kpi-icon-wrap green"><Bot size={17} /></span>
          </div>
          <div className="kpi-value">{kpis.aiResolutionRate}%</div>
          <div className="kpi-foot">
            <span>بمتوسط سرعة رد</span>
            <strong className="tabular">{kpis.avgResponseSeconds} ثانية</strong>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>التعليقات → رسائل خاصة</span>
            <span className="kpi-icon-wrap blue"><MessageSquareReply size={17} /></span>
          </div>
          <div className="kpi-value">{kpis.commentDmConversion}%</div>
          <div className="kpi-foot">
            <span>{kpis.dmsFromComments} خاص من أصل {kpis.commentsProcessed} تعليق</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-top">
            <span>بانتظار متابعة بشرية</span>
            <span className="kpi-icon-wrap amber"><AlertTriangle size={17} /></span>
          </div>
          <div className="kpi-value">{kpis.activeHandoffCount}</div>
          <div className="kpi-foot">
            <span>إجمالي التحويلات: {kpis.humanHandoffs}</span>
          </div>
        </div>
      </div>

      <div className="overview-grid-2">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">تقرير التفاعل اليومي (رد ذكي مقابل تحويل بشري)</h2>
              <p className="card-subtitle">مراقبة حجم الرسائل وأداء الذكاء الاصطناعي خلال الأيام الماضية</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: '#0b6e5d', display: 'inline-block' }} />
                رد ذكي
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: '#d97706', display: 'inline-block' }} />
                تحويل لموظف
              </span>
            </div>
          </div>
          <div className="card-body">
            <div className="chart-wrap">
              <DailyActivityChart metrics={dailyMetrics} />
            </div>
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">توزيع الرسائل حسب المنصة</h2>
              <p className="card-subtitle">حالة الاتصال وحصة كل قناة</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => onNavigate('integrations')}>
              إدارة الربط
            </button>
          </div>
          <div className="card-body">
            {platforms.map((p) => {
              const meta = PLATFORM_META[p.id];
              const pct = Math.round((p.messages_received / totalPlatformMsgs) * 100);
              return (
                <div className="progress-row" key={p.id}>
                  <div className="progress-meta">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 600 }}>
                      <span style={{ color: meta.color, display: 'inline-flex' }}>
                        <PlatformGlyph platform={p.id} size={15} />
                      </span>
                      {meta.label}
                      <span className={`status-dot ${p.connected ? 'green' : 'gray'}`} title={p.connected ? 'متصل' : 'بانتظار مفتاح API'} />
                    </span>
                    <span className="tabular" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {p.messages_received} ({pct}%)
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.max(pct, 3)}%`, background: meta.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <div className="overview-grid-equal">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">محادثات بانتظار تدخّل موظف (Human Handoff)</h2>
              <p className="card-subtitle">الرد الآلي موقوف مؤقتاً لها حتى تتابعها أنت أو فريقك</p>
            </div>
            <button className="btn btn-amber btn-sm" onClick={() => onNavigate('inbox')}>
              فتح الصندوق
            </button>
          </div>
          <div className="card-body" style={{ padding: '12px 16px' }}>
            {handoffQueue.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 12px' }}>
                <Bot size={26} />
                <span>ممتاز! لا توجد محادثات معلّقة بانتظار موظف حالياً.</span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {handoffQueue.map((c) => (
                  <div
                    key={c.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      padding: '11px 12px',
                      borderRadius: 12,
                      border: '1px solid var(--amber-border)',
                      background: '#fffdf5',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <div className={`platform-avatar ${c.platform}`}>
                        <PlatformGlyph platform={c.platform} size={17} />
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                          {c.customer_name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--amber)', marginTop: 2 }}>
                          {c.handoff_reason || 'تتطلب متابعة بشرية'}
                        </div>
                      </div>
                    </div>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => onNavigate('inbox', c.id)}
                    >
                      <span>رد الآن</span>
                      <ArrowLeft size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">أحدث أحداث Webhooks والردود</h2>
              <p className="card-subtitle">سجل مباشر لكل رسالة وتعليق استقبله النظام</p>
            </div>
            <Clock size={16} color="var(--text-muted)" />
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>المنصة</th>
                  <th>الحدث والملخص</th>
                  <th>الحالة</th>
                  <th>الوقت</th>
                </tr>
              </thead>
              <tbody>
                {webhookLogs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className={`platform-chip ${log.platform}`}>
                        {PLATFORM_META[log.platform as keyof typeof PLATFORM_META]?.short || log.platform}
                      </span>
                    </td>
                    <td style={{ maxWidth: 260, fontSize: '0.82rem' }}>
                      {log.summary.split(/(@[\w.-]+)/g).map((part, i) =>
                        part.startsWith('@') ? (
                          <bdi key={i} dir="ltr">{part}</bdi>
                        ) : (
                          <span key={i}>{part}</span>
                        )
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          log.status === 'handoff'
                            ? 'badge-amber'
                            : log.status === 'error'
                              ? 'badge-red'
                              : 'badge-brand'
                        }`}
                      >
                        {log.status === 'handoff' ? 'تحويل' : log.status === 'error' ? 'خطأ' : 'تمت المعالجة'}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.77rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {formatRelativeTime(log.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {topIntents.length > 0 && (
        <section className="card" style={{ marginTop: 16 }}>
          <div className="card-header">
            <h2 className="card-title">أكثر مواضيع واستفسارات الزبائن</h2>
          </div>
          <div className="card-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            {topIntents.map((item) => (
              <div
                key={item.intent}
                style={{
                  padding: '8px 14px',
                  borderRadius: 999,
                  background: 'var(--bg)',
                  border: '1px solid var(--border)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.85rem',
                  fontWeight: 600,
                }}
              >
                <span>{item.intent}</span>
                <span className="badge badge-brand tabular">{item.count}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
