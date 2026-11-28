import React from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Info,
  Plus,
  User,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import type { AppTab } from './types';
import HomePage from './pages/HomePage';
import AnalyticsPage from './pages/AnalyticsPage';
import FoodsPage from './pages/FoodsPage';
import SettingsPage from './pages/SettingsPage';
import CaptureSheet from './components/capture/CaptureSheet';
import UpdateModal from './components/settings/UpdateModal';

interface NavItemConfig {
  id: AppTab;
  label: string;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const LEFT_TABS: NavItemConfig[] = [
  { id: 'home', label: '今日', Icon: Flame },
  { id: 'analytics', label: '趋势', Icon: BarChart3 },
];

const RIGHT_TABS: NavItemConfig[] = [
  { id: 'foods', label: '食库', Icon: BookOpen },
  { id: 'settings', label: '我的', Icon: User },
];

const ToastViewport: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      className="shell-fixed top-0 z-[70] pointer-events-none px-4 pt-safe"
      aria-live="polite"
    >
      <div className="pt-3 flex flex-col items-center gap-2">
        {toasts.map((toast) => {
          const Icon =
            toast.variant === 'success'
              ? CheckCircle2
              : toast.variant === 'error'
                ? AlertCircle
                : Info;
          const iconColor =
            toast.variant === 'success'
              ? 'text-[var(--emerald)]'
              : toast.variant === 'error'
                ? 'text-[var(--danger)]'
                : 'text-[var(--text-secondary)]';

          return (
            <button
              key={toast.id}
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="pointer-events-auto animate-toast-in flex items-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-medium shadow-lg"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
              <span>{toast.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const FloatingBottomNav: React.FC = () => {
  const { activeTab, setActiveTab, openCapture, triggerHaptic } = useApp();

  const handleSelect = (tab: AppTab) => {
    if (tab !== activeTab) {
      triggerHaptic(6);
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  };

  const renderTab = ({ id, label, Icon }: NavItemConfig) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        type="button"
        onClick={() => handleSelect(id)}
        aria-current={active ? 'page' : undefined}
        className="press-scale flex-1 flex flex-col items-center justify-center gap-1 py-2 min-h-[52px] transition-colors"
        style={{
          color: active ? 'var(--text)' : 'var(--text-secondary)',
        }}
      >
        <Icon className="w-[21px] h-[21px]" strokeWidth={active ? 2.3 : 1.8} />
        <span
          className={`text-[10px] leading-none tracking-wide ${
            active ? 'font-semibold' : 'font-medium opacity-80'
          }`}
        >
          {label}
        </span>
      </button>
    );
  };

  return (
    <nav
      aria-label="主导航"
      className="shell-fixed bottom-0 z-30 pointer-events-none px-4 pb-safe"
    >
      <div className="pb-3 pt-1">
        <div className="glass-pill pointer-events-auto rounded-[28px] px-2 py-1 flex items-center justify-between">
          <div className="flex flex-1 items-center">
            {LEFT_TABS.map(renderTab)}
          </div>

          {/* Center elevated Cal AI-inspired capture button */}
          <div className="px-1.5 -mt-5">
            <button
              type="button"
              onClick={() => openCapture('camera')}
              aria-label="拍照或记录饮食"
              className="press-scale w-14 h-14 rounded-full flex items-center justify-center transition-transform"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
                boxShadow:
                  '0 10px 24px rgba(0, 0, 0, 0.22), 0 0 0 4px var(--bg)',
              }}
            >
              <Plus className="w-7 h-7" strokeWidth={2.5} />
            </button>
          </div>

          <div className="flex flex-1 items-center">
            {RIGHT_TABS.map(renderTab)}
          </div>
        </div>
      </div>
    </nav>
  );
};

const AppShell: React.FC = () => {
  const { isLoading, activeTab } = useApp();

  return (
    <div className="app-shell">
      <ToastViewport />

      {isLoading ? (
        <main className="flex-1 flex flex-col items-center justify-center gap-3 px-6 pt-safe pb-safe">
          <div
            className="w-12 h-12 rounded-2xl flex items-center justify-center animate-pulse-ring"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Flame className="w-6 h-6 text-[var(--emerald)]" />
          </div>
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            正在载入食刻...
          </p>
        </main>
      ) : (
        <>
          <main className="flex-1 pb-nav pt-safe">
            {activeTab === 'home' && <HomePage />}
            {activeTab === 'analytics' && <AnalyticsPage />}
            {activeTab === 'foods' && <FoodsPage />}
            {activeTab === 'settings' && <SettingsPage />}
          </main>
          <FloatingBottomNav />
          <CaptureSheet />
          <UpdateModal />
        </>
      )}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
};

export default App;
