import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Capacitor } from '@capacitor/core';
import {
  AlertCircle,
  ArrowDownCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  canUseNativeAndroidUpdater,
  cancelNativeApkDownload,
  formatBytes,
  retryInstallDownloadedApk,
  startNativeApkUpdate,
  type DownloadProgressEvent,
} from '../../services/appUpdater';

type AndroidUpdatePhase =
  | 'idle'
  | 'downloading'
  | 'permission_required'
  | 'installing'
  | 'error';

interface NoteLine {
  kind: 'heading' | 'bullet' | 'text';
  text: string;
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseReleaseNotes(raw: string): NoteLine[] {
  if (!raw.trim()) {
    return [{ kind: 'bullet', text: '多项体验优化与稳定性提升' }];
  }

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: NoteLine[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip markdown table dividers or HTML comments
    if (/^<!--[\s\S]*-->$/.test(trimmed) || /^\|?[-:\s|]+\|?$/.test(trimmed)) continue;

    if (/^#{1,4}\s+/.test(trimmed)) {
      const cleaned = stripInlineMarkdown(trimmed.replace(/^#{1,4}\s+/, ''));
      if (cleaned) out.push({ kind: 'heading', text: cleaned });
    } else if (/^[-*•]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const cleaned = stripInlineMarkdown(trimmed.replace(/^([-*•]|\d+\.)\s+/, ''));
      if (cleaned) out.push({ kind: 'bullet', text: cleaned });
    } else {
      const cleaned = stripInlineMarkdown(trimmed);
      if (cleaned) out.push({ kind: 'text', text: cleaned });
    }
  }

  return out.length > 0 ? out : [{ kind: 'bullet', text: '多项体验优化与稳定性提升' }];
}

export const UpdateModal: React.FC = () => {
  const {
    updateInfo,
    isUpdateModalOpen,
    closeUpdateModal,
    dismissUpdateVersion,
    showToast,
    triggerHaptic,
  } = useApp();

  const [phase, setPhase] = useState<AndroidUpdatePhase>('idle');
  const [progress, setProgress] = useState<DownloadProgressEvent>({
    percent: 0,
    downloadedBytes: 0,
    totalBytes: 0,
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRefreshingWeb, setIsRefreshingWeb] = useState(false);

  const isNativeAndroid = canUseNativeAndroidUpdater();
  const isNativeIOS =
    Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'ios';

  useEffect(() => {
    if (isUpdateModalOpen) {
      setPhase('idle');
      setProgress({ percent: 0, downloadedBytes: 0, totalBytes: 0 });
      setErrorMsg(null);
      setIsRefreshingWeb(false);
    }
  }, [isUpdateModalOpen, updateInfo?.latestVersion]);

  useEffect(() => {
    if (!isUpdateModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isUpdateModalOpen]);

  const noteLines = useMemo(
    () => parseReleaseNotes(updateInfo?.releaseNotes ?? ''),
    [updateInfo?.releaseNotes]
  );

  if (!isUpdateModalOpen || !updateInfo) return null;

  const isDownloading = phase === 'downloading';

  const packageSizeLabel = isNativeAndroid
    ? updateInfo.apkSize > 0
      ? formatBytes(updateInfo.apkSize)
      : ''
    : isNativeIOS
      ? updateInfo.ipaSize > 0
        ? formatBytes(updateInfo.ipaSize)
        : ''
      : '';

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleClose = () => {
    if (isDownloading) {
      void cancelNativeApkDownload();
    }
    closeUpdateModal();
  };

  const handleStartAndroidDownload = async () => {
    if (!updateInfo.apkUrl || isDownloading) return;
    triggerHaptic(10);
    setErrorMsg(null);
    setProgress({
      percent: 0,
      downloadedBytes: 0,
      totalBytes: updateInfo.apkSize || 0,
    });
    setPhase('downloading');

    try {
      const result = await startNativeApkUpdate(
        updateInfo.apkUrl,
        updateInfo.latestVersion,
        (ev) => setProgress(ev)
      );

      if (result.status === 'permission_required') {
        setPhase('permission_required');
      } else if (result.status === 'installing') {
        setPhase('installing');
        triggerHaptic([10, 30, 10]);
      } else {
        setPhase('idle');
        showToast('正在通过浏览器下载安装包…', 'info');
        openExternal(updateInfo.apkUrl);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '下载更新失败，请重试或改用浏览器下载';
      if (/cancel|取消/i.test(msg)) {
        setPhase('idle');
        showToast('已取消下载', 'info');
        return;
      }
      setErrorMsg(msg);
      setPhase('error');
    }
  };

  const handleCancelDownload = async () => {
    triggerHaptic(8);
    try {
      await cancelNativeApkDownload();
    } finally {
      setPhase('idle');
      showToast('已取消下载', 'info');
    }
  };

  const handleRetryInstall = async () => {
    triggerHaptic(10);
    setErrorMsg(null);
    try {
      const result = await retryInstallDownloadedApk();
      if (result.status === 'permission_required') {
        setPhase('permission_required');
        showToast('请先在系统设置中开启「允许来自此来源的应用」', 'info');
      } else if (result.status === 'installing') {
        setPhase('installing');
      } else if (updateInfo.apkUrl) {
        openExternal(updateInfo.apkUrl);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '调起安装失败，请尝试重新下载';
      setErrorMsg(msg);
      setPhase('error');
    }
  };

  const handleRefreshWebApp = async () => {
    if (isRefreshingWeb) return;
    setIsRefreshingWeb(true);
    triggerHaptic(10);
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            try {
              await reg.update();
              await reg.unregister();
            } catch {
              // Ignore individual SW errors
            }
          })
        );
      }
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k)));
      }
    } catch {
      // Proceed to reload regardless
    }
    window.location.reload();
  };

  const totalBytesForDisplay = progress.totalBytes > 0 ? progress.totalBytes : updateInfo.apkSize;
  const clampedPercent = progress.percent >= 0 ? Math.min(100, Math.max(0, progress.percent)) : -1;

  const modalContent = (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center p-3 sm:p-4 animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={(e) => {
        e.stopPropagation();
        if (!isDownloading) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`发现新版本 v${updateInfo.latestVersion}`}
    >
      <div
        className="w-full max-w-[400px] max-h-[86dvh] rounded-[28px] flex flex-col overflow-hidden animate-sheet-up"
        style={{
          backgroundColor: 'var(--surface)',
          boxShadow: 'var(--shadow-float)',
          border: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-3 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 15%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <ArrowDownCircle className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="text-[18px] font-bold text-[var(--text)] leading-tight truncate">
                  发现新版本 v{updateInfo.latestVersion}
                </h3>
                <Sparkles className="w-4 h-4 shrink-0 text-[var(--emerald)]" />
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 tabular-nums">
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                    color: 'var(--emerald)',
                  }}
                >
                  v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                </span>
                {packageSizeLabel && (
                  <span
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {packageSizeLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="关闭更新提示"
            className="press-scale w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Release Notes */}
        <div className="px-5 pb-4 flex-1 min-h-0 overflow-y-auto no-scrollbar">
          <div
            className="rounded-2xl p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-[var(--text-tertiary)]">
              更新内容
            </p>
            <div className="space-y-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
              {noteLines.map((item, idx) =>
                item.kind === 'heading' ? (
                  <p
                    key={idx}
                    className="text-[13px] font-bold text-[var(--text)] pt-1 first:pt-0"
                  >
                    {item.text}
                  </p>
                ) : item.kind === 'bullet' ? (
                  <div key={idx} className="flex items-start gap-2">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0 mt-[8px]"
                      style={{ backgroundColor: 'var(--emerald)' }}
                    />
                    <span className="flex-1 break-words">{item.text}</span>
                  </div>
                ) : (
                  <p key={idx} className="break-words">
                    {item.text}
                  </p>
                )
              )}
            </div>
          </div>
        </div>

        {/* Smart Platform Action Area */}
        <div
          className="px-5 pt-3.5 pb-4 pb-safe space-y-3 shrink-0"
          style={{ borderTop: '1px solid var(--border)' }}
        >
          {isNativeAndroid && updateInfo.apkUrl ? (
            <div className="space-y-2.5">
              {phase === 'downloading' && (
                <div
                  className="rounded-2xl p-3.5 space-y-2.5"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="flex items-center justify-between text-[12.5px] font-semibold tabular-nums">
                    <span className="text-[var(--text)]">
                      正在下载安装包 {clampedPercent >= 0 ? `${clampedPercent}%` : '连接中…'}
                    </span>
                    <span className="text-[var(--text-secondary)] text-[11.5px]">
                      {formatBytes(progress.downloadedBytes)}
                      {totalBytesForDisplay > 0 ? ` / ${formatBytes(totalBytesForDisplay)}` : ''}
                    </span>
                  </div>

                  <div
                    className="w-full h-2 rounded-full overflow-hidden"
                    style={{ backgroundColor: 'var(--border-strong)' }}
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        clampedPercent < 0 ? 'w-1/2 animate-pulse' : ''
                      }`}
                      style={{
                        width: clampedPercent >= 0 ? `${clampedPercent}%` : undefined,
                        backgroundColor: 'var(--emerald)',
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCancelDownload()}
                    className="press-scale w-full min-h-[40px] rounded-xl text-[13px] font-semibold"
                    style={{
                      backgroundColor: 'var(--surface)',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    取消下载
                  </button>
                </div>
              )}

              {phase === 'permission_required' && (
                <>
                  <div
                    className="rounded-2xl px-3.5 py-3 flex items-start gap-2 text-[12.5px] leading-relaxed"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--carbs) 13%, var(--surface-subtle))',
                      color: 'var(--text)',
                      border: '1px solid color-mix(in srgb, var(--carbs) 32%, var(--border))',
                    }}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 text-[var(--carbs)] mt-0.5" />
                    <span>
                      已下载完成！请在刚跳转的系统设置中开启「允许来自此来源的应用」，返回后点下方按钮立即完成安装
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRetryInstall()}
                    className="press-scale w-full min-h-[48px] rounded-2xl text-[14.5px] font-bold flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: 'var(--emerald)',
                      color: '#FFFFFF',
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>已开启权限，立即安装</span>
                  </button>
                </>
              )}

              {phase === 'installing' && (
                <>
                  <div
                    className="rounded-2xl px-3.5 py-3 flex items-start gap-2 text-[12.5px] leading-relaxed"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--emerald) 12%, var(--surface-subtle))',
                      color: 'var(--text)',
                      border: '1px solid color-mix(in srgb, var(--emerald) 28%, var(--border))',
                    }}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--emerald)] mt-0.5" />
                    <span>已调起系统安装界面，请点击确认更新（数据会自动保留）</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRetryInstall()}
                    className="press-scale w-full min-h-[46px] rounded-2xl text-[14px] font-bold flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>重新调起安装</span>
                  </button>
                </>
              )}

              {(phase === 'idle' || phase === 'error') && (
                <>
                  {errorMsg && (
                    <div
                      className="rounded-2xl px-3.5 py-2.5 flex items-start gap-2 text-[12px] leading-relaxed"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
                        color: 'var(--danger)',
                      }}
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleStartAndroidDownload()}
                    className="press-scale w-full min-h-[50px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <Download className="w-4 h-4" />
                    <span>{phase === 'error' ? '重试下载并安装' : '立即下载并安装'}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => openExternal(updateInfo.apkUrl!)}
                className="w-full py-1 text-center text-[12px] font-medium text-[var(--text-tertiary)] inline-flex items-center justify-center gap-1 hover:text-[var(--text-secondary)]"
              >
                <span>若下载较慢，使用浏览器下载</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          ) : isNativeIOS ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  openExternal(updateInfo.ipaUrl || updateInfo.htmlUrl);
                }}
                className="press-scale w-full min-h-[50px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Download className="w-4 h-4" />
                <span>下载新版 IPA 安装包</span>
              </button>
              <p className="text-[11.5px] leading-relaxed text-[var(--text-tertiary)] text-center px-1">
                受 iOS 系统限制无法应用内自装，下载后用 Sideloadly / AltStore / 爱思助手覆盖安装即可保留数据
              </p>
            </div>
          ) : (
            /* Web / PWA */
            <div className="space-y-2">
              <button
                type="button"
                disabled={isRefreshingWeb}
                onClick={() => void handleRefreshWebApp()}
                className="press-scale w-full min-h-[50px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                {isRefreshingWeb ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>正在刷新新版…</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>刷新获取网页新版</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => openExternal(updateInfo.htmlUrl)}
                className="press-scale w-full min-h-[42px] rounded-2xl text-[13px] font-semibold flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>前往下载 Android / iOS 安装包</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Footer Dismiss / Later Actions */}
          <div className="grid grid-cols-2 gap-2 pt-0.5">
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => {
                triggerHaptic(5);
                dismissUpdateVersion(updateInfo.latestVersion);
              }}
              className="press-scale min-h-[40px] rounded-xl text-[13px] font-medium text-[var(--text-tertiary)] disabled:opacity-40"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              跳过此版本
            </button>
            <button
              type="button"
              disabled={isDownloading}
              onClick={() => {
                triggerHaptic(5);
                closeUpdateModal();
              }}
              className="press-scale min-h-[40px] rounded-xl text-[13px] font-semibold text-[var(--text-secondary)] disabled:opacity-40"
              style={{ backgroundColor: 'var(--surface-subtle)' }}
            >
              稍后再说
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
};

export default UpdateModal;
