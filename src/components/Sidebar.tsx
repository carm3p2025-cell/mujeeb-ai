import {
  BarChart3,
  BookOpen,
  Bot,
  Inbox,
  MessageSquareReply,
  Plug,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { AIStatus, PageId } from '../types';

interface SidebarProps {
  activePage: PageId;
  onSelect: (page: PageId) => void;
  handoffCount: number;
  unreadCount: number;
  aiStatus: AIStatus | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  onSelect,
  handoffCount,
  unreadCount,
  aiStatus,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const nav = (id: PageId) => {
    onSelect(id);
    onCloseMobile();
  };

  const activeProviderLabel =
    aiStatus?.activeProvider === 'gemini'
      ? 'Google Gemini (مباشر)'
      : aiStatus?.activeProvider === 'openai'
        ? 'OpenAI GPT (مباشر)'
        : 'وضع المحاكاة الذكي';

  const isLive = aiStatus?.activeProvider === 'gemini' || aiStatus?.activeProvider === 'openai';

  return (
    <>
      <div className={`sidebar-overlay ${mobileOpen ? 'open' : ''}`} onClick={onCloseMobile} />
      <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Bot size={22} />
          </div>
          <div>
            <div className="brand-title">مُجيب الذكي</div>
            <div className="brand-subtitle">الرد الموحّد على السوشيال ميديا</div>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="القائمة الرئيسية">
          <div className="nav-section-label">التشغيل والمتابعة</div>

          <button
            id="nav-overview"
            className={`nav-item ${activePage === 'overview' ? 'active' : ''}`}
            onClick={() => nav('overview')}
          >
            <BarChart3 size={18} />
            <span>نظرة عامة وتقارير</span>
          </button>

          <button
            id="nav-inbox"
            className={`nav-item ${activePage === 'inbox' ? 'active' : ''}`}
            onClick={() => nav('inbox')}
          >
            <Inbox size={18} />
            <span>صندوق الرسائل الموحّد</span>
            {handoffCount > 0 ? (
              <span className="nav-badge amber" title="محادثات بانتظار موظف">
                {handoffCount}
              </span>
            ) : unreadCount > 0 ? (
              <span className="nav-badge brand">{unreadCount}</span>
            ) : null}
          </button>

          <button
            id="nav-comments"
            className={`nav-item ${activePage === 'comments' ? 'active' : ''}`}
            onClick={() => nav('comments')}
          >
            <MessageSquareReply size={18} />
            <span>أتمتة التعليقات والخاص</span>
          </button>

          <div className="nav-section-label">الذكاء الاصطناعي والبيانات</div>

          <button
            id="nav-knowledge"
            className={`nav-item ${activePage === 'knowledge' ? 'active' : ''}`}
            onClick={() => nav('knowledge')}
          >
            <BookOpen size={18} />
            <span>القاعدة المعرفية</span>
          </button>

          <button
            id="nav-simulator"
            className={`nav-item ${activePage === 'simulator' ? 'active' : ''}`}
            onClick={() => nav('simulator')}
          >
            <Sparkles size={18} />
            <span>المحاكي الذكي</span>
          </button>

          <div className="nav-section-label">الربط والإعدادات</div>

          <button
            id="nav-integrations"
            className={`nav-item ${activePage === 'integrations' ? 'active' : ''}`}
            onClick={() => nav('integrations')}
          >
            <Plug size={18} />
            <span>ربط المنصات و Webhooks</span>
          </button>

          <button
            id="nav-settings"
            className={`nav-item ${activePage === 'settings' ? 'active' : ''}`}
            onClick={() => nav('settings')}
          >
            <Settings size={18} />
            <span>إعدادات النشاط واللهجة</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="ai-engine-card">
            <div className="ai-engine-card-row">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <span className={`status-dot ${isLive ? 'green' : 'amber'}`} />
                <span>محرك الذكاء</span>
              </span>
              <span style={{ fontSize: '0.73rem', color: isLive ? 'var(--green)' : 'var(--amber)' }}>
                {isLive ? 'متصل' : 'تجريبي'}
              </span>
            </div>
            <div className="ai-engine-card-sub">{activeProviderLabel}</div>
          </div>
        </div>
      </aside>
    </>
  );
}
