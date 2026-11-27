import React, { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Globe,
  Share,
  Smartphone,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

const PWAInstallCard: React.FC = () => {
  const {
    isStandalonePWA,
    canInstallPWA,
    isIOS,
    triggerInstallPrompt,
    showToast,
    triggerHaptic,
  } = useApp();

  const isNativeApp = Capacitor.isNativePlatform();
  const nativePlatform = Capacitor.getPlatform();
  const platformLabel =
    nativePlatform === 'ios'
      ? 'iOS'
      : nativePlatform === 'android'
        ? 'Android'
        : '移动端';

  const [showGuide, setShowGuide] = useState(!isStandalonePWA && isIOS);
  const [guideTab, setGuideTab] = useState<'ios' | 'android'>(isIOS ? 'ios' : 'android');
  const [isPrompting, setIsPrompting] = useState(false);

  if (isNativeApp) {
    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
            应用运行模式
          </h2>
          <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
            {platformLabel} 客户端 · 本地优先
          </span>
        </div>

        <div className="card-surface rounded-[24px] p-4">
          <div className="flex items-start gap-3">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 15%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <CheckCircle2 className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--emerald) 15%, transparent)',
                    color: 'var(--emerald)',
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>已作为原生 App 运行</span>
                </span>
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {platformLabel} 原生版
                </span>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                已启用原生相机拍餐、系统状态栏深浅色同步及本地离线存储，零订阅永久免费使用。
              </p>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const handleInstallClick = async () => {
    if (isPrompting) return;
    setIsPrompting(true);
    triggerHaptic(10);
    try {
      const accepted = await triggerInstallPrompt();
      if (!accepted) {
        showToast('你也可以通过浏览器菜单手动「添加到主屏幕」', 'info');
      }
    } finally {
      setIsPrompting(false);
    }
  };

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[13px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
          安装到手机主屏幕
        </h2>
        <span className="text-[11px] font-medium text-[var(--text-tertiary)]">
          免应用商店 · 像原生 App 一样使用
        </span>
      </div>

      <div className="card-surface rounded-[24px] p-4 space-y-3.5">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
            style={{
              backgroundColor: isStandalonePWA
                ? 'color-mix(in srgb, var(--emerald) 15%, transparent)'
                : 'var(--surface-subtle)',
              color: isStandalonePWA ? 'var(--emerald)' : 'var(--text)',
            }}
          >
            {isStandalonePWA ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <Smartphone className="w-5 h-5" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            {isStandalonePWA ? (
              <>
                <div className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold mb-1"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--emerald) 15%, transparent)',
                    color: 'var(--emerald)',
                  }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>已作为独立 App 安装运行</span>
                </div>
                <p className="text-[12.5px] text-[var(--text-secondary)] leading-relaxed">
                  你正在全屏独立模式下使用「食刻」，支持离线查阅中餐食库与饮食记录。
                </p>
              </>
            ) : (
              <>
                <p className="text-[15px] font-bold text-[var(--text)]">
                  将「食刻」添加到手机桌面
                </p>
                <p className="text-[12.5px] text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                  无需下载安装包，秒开全屏体验，支持离线记录与本地隐私存储。
                </p>
              </>
            )}
          </div>
        </div>

        {/* 1-Tap Native Install Prompt when supported */}
        {canInstallPWA && !isStandalonePWA && (
          <button
            type="button"
            disabled={isPrompting}
            onClick={() => void handleInstallClick()}
            className="press-scale w-full min-h-[48px] rounded-2xl text-[14.5px] font-bold flex items-center justify-center gap-2"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            <Download className="w-4 h-4" />
            <span>一键安装到手机桌面</span>
          </button>
        )}

        {/* Expandable iOS / Android Manual Guide */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic(5);
            setShowGuide((v) => !v);
          }}
          className="press-scale w-full min-h-[42px] rounded-2xl px-3.5 text-[13px] font-semibold flex items-center justify-between"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            color: 'var(--text)',
          }}
        >
          <span>查看 iOS / Android 安装步骤</span>
          {showGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showGuide && (
          <div className="space-y-3 pt-0.5 animate-fade-in">
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-xl"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              {[
                { id: 'ios' as const, label: 'iPhone (Safari)' },
                { id: 'android' as const, label: 'Android (Chrome)' },
              ].map((t) => {
                const active = guideTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setGuideTab(t.id)}
                    className="min-h-[36px] rounded-lg text-[12.5px] font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--surface)' : 'transparent',
                      color: active ? 'var(--text)' : 'var(--text-secondary)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {guideTab === 'ios' ? (
              <ol className="space-y-2 text-[12.5px] text-[var(--text-secondary)] leading-relaxed pl-1">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    1
                  </span>
                  <span>
                    请使用系统自带的 <strong className="text-[var(--text)]">Safari 浏览器</strong> 打开本页面。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    2
                  </span>
                  <span className="inline-flex items-center flex-wrap gap-1">
                    点击底部工具栏的
                    <Share className="w-3.5 h-3.5 inline text-[var(--text)]" />
                    <strong className="text-[var(--text)]">分享图标</strong>。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    3
                  </span>
                  <span>
                    向下滑动菜单，点击 <strong className="text-[var(--text)]">「添加到主屏幕」</strong>，再点右上角「添加」即可！
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-[12.5px] text-[var(--text-secondary)] leading-relaxed pl-1">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    1
                  </span>
                  <span>
                    在 <strong className="text-[var(--text)]">Chrome / Edge</strong> 中打开本页面。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    2
                  </span>
                  <span>
                    点击浏览器右上角 <strong className="text-[var(--text)]">「⋮ 菜单」</strong>。
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 bg-[var(--surface-subtle)] text-[var(--text)]">
                    3
                  </span>
                  <span>
                    选择 <strong className="text-[var(--text)]">「安装应用」或「添加到主屏幕」</strong> 即可生成桌面图标。
                  </span>
                </li>
              </ol>
            )}

            <div
              className="rounded-xl px-3 py-2.5 flex items-start gap-2 text-[11.5px] text-[var(--text-secondary)] leading-relaxed"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <Globe className="w-3.5 h-3.5 shrink-0 text-[var(--water)] mt-0.5" />
              <span>
                小贴士：实时相机取景与 PWA 离线安装在 HTTPS 网址下体验最佳（推荐免费托管到 Vercel 或 Cloudflare Pages，零服务器费用）。
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default PWAInstallCard;
