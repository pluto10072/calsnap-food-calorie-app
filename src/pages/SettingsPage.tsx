import React, { useState } from 'react';
import {
  ArrowDownCircle,
  Loader2,
  MessageSquarePlus,
  Monitor,
  Moon,
  RefreshCw,
  Sparkles,
  Sun,
  Vibrate,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { APP_VERSION } from '../services/nutritionCalc';
import type { ThemeMode } from '../types';
import AIConfigSection from '../components/settings/AIConfigSection';
import DataBackupSection from '../components/settings/DataBackupSection';
import FeedbackModal from '../components/settings/FeedbackModal';
import ProfileGoalSection from '../components/settings/ProfileGoalSection';
import PWAInstallCard from '../components/settings/PWAInstallCard';

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'system', label: '跟随系统', Icon: Monitor },
  { id: 'light', label: '浅色', Icon: Sun },
  { id: 'dark', label: '深色', Icon: Moon },
];

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    onClick={() => onChange(!checked)}
    className="relative inline-flex h-[30px] w-[52px] shrink-0 items-center rounded-full transition-colors duration-200 cursor-pointer"
    style={{
      backgroundColor: checked ? 'var(--emerald)' : 'var(--surface-subtle)',
      border: `1px solid ${checked ? 'transparent' : 'var(--border-strong)'}`,
    }}
  >
    <span
      className="inline-block h-[24px] w-[24px] rounded-full bg-white shadow-sm transition-transform duration-200"
      style={{
        transform: checked ? 'translateX(24px)' : 'translateX(2px)',
      }}
    />
  </button>
);

const SettingsPage: React.FC = () => {
  const {
    settings,
    updateSettings,
    triggerHaptic,
    updateInfo,
    isCheckingUpdate,
    checkForUpdates,
    openUpdateModal,
  } = useApp();

  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const hasAvailableUpdate = Boolean(updateInfo?.hasUpdate);

  return (
    <div className="px-5 pt-5 pb-8 space-y-6">
      {/* Page Header */}
      <header className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-[var(--text)] leading-tight">
            我的
          </h1>
          <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5">
            食刻 · CalSnap — 零订阅中餐 AI 热量记录
          </p>
        </div>
        <span
          className="text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0"
          style={{
            backgroundColor: 'var(--surface)',
            color: 'var(--text-secondary)',
            border: '1px solid var(--border)',
          }}
        >
          v{APP_VERSION}
        </span>
      </header>

      {/* 1. Profile & Smart Calorie Goals */}
      <ProfileGoalSection />

      {/* 2. BYOK AI Vision Model Config */}
      <AIConfigSection />

      {/* 3. PWA Install to Home Screen */}
      <PWAInstallCard />

      {/* 4. Appearance & Preferences */}
      <section className="space-y-2.5">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)] px-1">
          外观与偏好
        </h2>

        <div className="card-surface rounded-[24px] p-4 space-y-4">
          {/* Theme Segmented Control */}
          <div className="space-y-2">
            <span className="block text-[13.5px] font-semibold text-[var(--text)]">
              界面主题
            </span>
            <div
              className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              {THEME_OPTIONS.map(({ id, label, Icon }) => {
                const active = settings.theme === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(6);
                      void updateSettings({ theme: id });
                    }}
                    className="press-scale min-h-[42px] rounded-xl flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--text)' : 'var(--text-secondary)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Switches */}
          <div
            className="pt-3 space-y-3.5"
            style={{ borderTop: '1px solid var(--border)' }}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  <Vibrate className="w-4 h-4 text-[var(--text-secondary)]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--text)] leading-tight">
                    触感震动反馈
                  </p>
                  <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">
                    拍照、微调分量和保存时提供轻微震动提示
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.hapticsEnabled}
                ariaLabel="切换触感震动反馈"
                onChange={(next) => {
                  void updateSettings({ hapticsEnabled: next });
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  <Sparkles className="w-4 h-4 text-[var(--emerald)]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[var(--text)] leading-tight">
                    显示餐食健康评分
                  </p>
                  <p className="text-[11.5px] text-[var(--text-secondary)] mt-0.5">
                    根据蛋白质、纤维与用油情况展示 1–10 营养评分
                  </p>
                </div>
              </div>
              <ToggleSwitch
                checked={settings.showHealthScore}
                ariaLabel="切换显示餐食健康评分"
                onChange={(next) => {
                  triggerHaptic(5);
                  void updateSettings({ showHealthScore: next });
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. Data Backup & Privacy */}
      <DataBackupSection />

      {/* 6. User Feedback Card */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            用户反馈
          </h2>
          <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
            国内直连 · 按版本分组
          </span>
        </div>

        <div className="card-surface rounded-[24px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <MessageSquarePlus className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-[14.5px] font-bold text-[var(--text)] leading-tight">
                问题反馈与建议
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 truncate">
                国内免梯子直连 · 应用内提交与查看公开反馈
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(8);
              setIsFeedbackOpen(true);
            }}
            className="press-scale shrink-0 min-h-[42px] px-4 rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              color: 'var(--text)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <span>去反馈</span>
          </button>
        </div>
      </section>

      {/* 7. App Update Card */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            应用更新
          </h2>
          {hasAvailableUpdate && updateInfo && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: 'var(--emerald)' }}
              />
              <span>发现新版本 v{updateInfo.latestVersion}</span>
            </span>
          )}
        </div>

        <div className="card-surface rounded-[24px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 relative"
              style={{
                backgroundColor: hasAvailableUpdate
                  ? 'color-mix(in srgb, var(--emerald) 15%, transparent)'
                  : 'var(--surface-subtle)',
                color: hasAvailableUpdate ? 'var(--emerald)' : 'var(--text-secondary)',
              }}
            >
              <ArrowDownCircle className="w-5 h-5" />
              {hasAvailableUpdate && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2"
                  style={{
                    backgroundColor: 'var(--danger)',
                    boxShadow: '0 0 0 2px var(--surface)',
                  }}
                />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[14.5px] font-bold text-[var(--text)] leading-tight tabular-nums">
                当前版本 v{APP_VERSION}
              </p>
              <p className="text-[12px] text-[var(--text-secondary)] mt-0.5 truncate tabular-nums">
                {hasAvailableUpdate && updateInfo
                  ? `最新版本 v${updateInfo.latestVersion} 可用`
                  : '自动检查新版，保留本地数据升级'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isCheckingUpdate}
            onClick={() => {
              triggerHaptic(8);
              if (hasAvailableUpdate) {
                openUpdateModal();
              } else {
                void checkForUpdates({ manual: true });
              }
            }}
            className="press-scale shrink-0 min-h-[42px] px-4 rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-1.5 disabled:opacity-55"
            style={
              hasAvailableUpdate
                ? {
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }
                : {
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border-strong)',
                  }
            }
          >
            {isCheckingUpdate ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>检查中</span>
              </>
            ) : hasAvailableUpdate ? (
              <span>立即更新</span>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                <span>检查更新</span>
              </>
            )}
          </button>
        </div>
      </section>

      {/* Minimalist Footer */}
      <footer className="text-center pt-1 pb-2 space-y-1">
        <p className="text-[12px] font-semibold text-[var(--text-secondary)] tabular-nums">
          食刻 CalSnap · v{APP_VERSION}
        </p>
        <p className="text-[11px] text-[var(--text-tertiary)] opacity-80">
          零会员费 · 隐私存本地 · 专为中餐打造
        </p>
      </footer>

      <FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} />
    </div>
  );
};

export default SettingsPage;
