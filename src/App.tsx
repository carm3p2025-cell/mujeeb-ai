import { CheckCircle2, Menu, RefreshCw, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { Sidebar } from './components/Sidebar';
import { CommentsPage } from './pages/CommentsPage';
import { InboxPage } from './pages/InboxPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { KnowledgePage } from './pages/KnowledgePage';
import { OverviewPage } from './pages/OverviewPage';
import { SettingsPage } from './pages/SettingsPage';
import { SimulatorPage } from './pages/SimulatorPage';
import type { OverviewData, PageId } from './types';

const PAGE_TITLES: Record<PageId, string> = {
  overview: 'نظرة عامة والإحصائيات اليومية',
  inbox: 'صندوق الرسائل والتعليقات الموحّد',
  comments: 'أتمتة التعليقات والرسائل الخاصة',
  knowledge: 'القاعدة المعرفية للذكاء الاصطناعي',
  simulator: 'المحاكي الذكي واختبار اللهجة العراقية',
  integrations: 'ربط المنصات وروابط Webhooks',
  settings: 'إعدادات النشاط التجاري ومحرّك الذكاء',
};

export function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [focusConversationId, setFocusConversationId] = useState<number | undefined>();
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const refreshOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
    } catch (err) {
      console.error('Failed to load overview:', err);
    }
  }, []);

  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  const navigate = (page: PageId, conversationId?: number) => {
    setFocusConversationId(conversationId);
    setActivePage(page);
  };

  return (
    <div className="app-shell">
      <Sidebar
        activePage={activePage}
        onSelect={(p) => navigate(p)}
        handoffCount={overview?.kpis.activeHandoffCount ?? 0}
        unreadCount={overview?.kpis.unreadTotal ?? 0}
        aiStatus={overview?.aiStatus ?? null}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-title-group">
            <button
              className="mobile-menu-btn"
              aria-label="فتح القائمة"
              onClick={() => setMobileOpen(true)}
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{PAGE_TITLES[activePage]}</h1>
          </div>

          <div className="topbar-actions">
            <button
              className="btn btn-soft btn-sm"
              onClick={() => navigate('simulator')}
            >
              <Sparkles size={15} />
              <span>تجربة الرد الذكي</span>
            </button>
            <button
              className="btn btn-secondary btn-icon"
              title="تحديث البيانات"
              onClick={() => {
                void refreshOverview();
                notify('تم تحديث البيانات');
              }}
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </header>

        <main className={`page-content ${activePage === 'inbox' ? 'compact-pad' : ''}`}>
          {activePage === 'overview' &&
            (overview ? (
              <OverviewPage data={overview} onNavigate={navigate} />
            ) : (
              <div className="empty-state">جاري تحميل لوحة التحكم...</div>
            ))}

          {activePage === 'inbox' && (
            <InboxPage
              initialConversationId={focusConversationId}
              onChanged={() => void refreshOverview()}
              notify={notify}
            />
          )}

          {activePage === 'comments' && <CommentsPage notify={notify} />}

          {activePage === 'knowledge' && <KnowledgePage notify={notify} />}

          {activePage === 'simulator' && (
            <SimulatorPage
              onOpenConversation={navigate}
              notify={notify}
            />
          )}

          {activePage === 'integrations' && (
            <IntegrationsPage
              onChanged={() => void refreshOverview()}
              notify={notify}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              onChanged={() => void refreshOverview()}
              notify={notify}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className="toast">
            <CheckCircle2 size={16} color="#4ade80" />
            <span>{toast}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
