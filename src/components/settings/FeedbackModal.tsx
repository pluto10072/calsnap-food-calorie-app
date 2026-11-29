import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Table2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  TENCENT_DOCS_FEEDBACK_FORM_URL,
  TENCENT_DOCS_FEEDBACK_VIEW_URL,
  fetchPublicFeedbackDoc,
  fetchPublicFeedbackVersions,
  getDetectedPlatformLabel,
  getFeedbackRepoDocsUrl,
  getVersionFeedbackDocUrl,
  type FeedbackVersionSummary,
  type PublicFeedbackDocResult,
} from '../../services/feedback';
import { APP_VERSION } from '../../services/nutritionCalc';

export interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TencentTab = 'form' | 'view';
type ActiveView = TencentTab | 'archive';

interface ParsedFeedbackEntry {
  heading: string;
  lines: string[];
}

function cleanInlineMarkdown(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s*/, '')
    .trim();
}

function parsePublicFeedbackMarkdown(markdown: string): ParsedFeedbackEntry[] {
  const withoutComments = markdown.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n/g, '\n');
  const lines = withoutComments.split('\n');

  const entries: ParsedFeedbackEntry[] = [];
  let current: ParsedFeedbackEntry | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed === '---') continue;
    if (trimmed.startsWith('# ')) continue;

    if (/^#{2,3}\s+/.test(trimmed)) {
      const heading = cleanInlineMarkdown(trimmed.replace(/^#{2,3}\s+/, ''));
      if (heading && !/^反馈列表$|^说明$/.test(heading)) {
        current = { heading, lines: [] };
        entries.push(current);
      }
      continue;
    }

    if (current) {
      const cleaned = cleanInlineMarkdown(trimmed.replace(/^[-*]\s+/, ''));
      if (cleaned) current.lines.push(cleaned);
    }
  }

  return entries.filter((e) => e.heading || e.lines.length > 0);
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const { showToast, triggerHaptic } = useApp();

  const [activeView, setActiveView] = useState<ActiveView>('form');
  const [lastTencentTab, setLastTencentTab] = useState<TencentTab>('form');
  const [copiedVersion, setCopiedVersion] = useState(false);

  // Per-iframe reload keys, lazy mount flags & loading states
  const [formReloadKey, setFormReloadKey] = useState(0);
  const [viewReloadKey, setViewReloadKey] = useState(0);
  const [hasMountedView, setHasMountedView] = useState(false);
  const [formLoaded, setFormLoaded] = useState(false);
  const [viewLoaded, setViewLoaded] = useState(false);

  // GitHub China-mirror archive viewer state
  const [versions, setVersions] = useState<FeedbackVersionSummary[]>([
    { version: APP_VERSION, count: 0 },
  ]);
  const [selectedArchiveVersion, setSelectedArchiveVersion] = useState(APP_VERSION);
  const [isLoadingArchive, setIsLoadingArchive] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiveDoc, setArchiveDoc] = useState<PublicFeedbackDocResult | null>(null);

  const platformLabel = useMemo(() => getDetectedPlatformLabel(), []);
  const versionTag = `v${APP_VERSION}`;

  useEffect(() => {
    if (!isOpen) {
      setFormLoaded(false);
      setViewLoaded(false);
      setHasMountedView(false);
      return;
    }
    setCopiedVersion(false);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const loadArchiveDoc = useCallback(async (versionToLoad: string, refreshList = false) => {
    setIsLoadingArchive(true);
    setArchiveError(null);
    try {
      const [docResult, versionList] = await Promise.all([
        fetchPublicFeedbackDoc(versionToLoad),
        refreshList ? fetchPublicFeedbackVersions() : Promise.resolve(null),
      ]);
      setArchiveDoc(docResult);
      if (versionList && versionList.length > 0) {
        setVersions(versionList);
      }
    } catch (err) {
      setArchiveError(
        err instanceof Error ? err.message : '拉取镜像存档失败，请检查网络后重试'
      );
    } finally {
      setIsLoadingArchive(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeView === 'archive') {
      void loadArchiveDoc(selectedArchiveVersion, true);
    }
  }, [activeView, isOpen, loadArchiveDoc, selectedArchiveVersion]);

  const parsedArchiveEntries = useMemo(
    () => (archiveDoc?.exists ? parsePublicFeedbackMarkdown(archiveDoc.markdown) : []),
    [archiveDoc]
  );

  if (!isOpen) return null;

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleCopyVersion = async () => {
    triggerHaptic(6);
    const ok = await copyTextToClipboard(versionTag);
    if (ok) {
      setCopiedVersion(true);
      showToast(`已复制版本号 ${versionTag}，可直接粘贴到表单`, 'success');
      window.setTimeout(() => setCopiedVersion(false), 1800);
    } else {
      showToast(`当前版本号：${versionTag}`, 'info');
    }
  };

  const handleSelectTencentTab = (tab: TencentTab) => {
    triggerHaptic(5);
    if (tab === 'view') {
      setHasMountedView(true);
    }
    setLastTencentTab(tab);
    setActiveView(tab);
  };

  const handleRefreshCurrent = () => {
    triggerHaptic(6);
    if (activeView === 'form') {
      setFormLoaded(false);
      setFormReloadKey((k) => k + 1);
    } else if (activeView === 'view') {
      setViewLoaded(false);
      setViewReloadKey((k) => k + 1);
    } else {
      void loadArchiveDoc(selectedArchiveVersion, true);
    }
  };

  const handleOpenExternalCurrent = () => {
    triggerHaptic(6);
    if (activeView === 'form') {
      openExternal(TENCENT_DOCS_FEEDBACK_FORM_URL);
    } else if (activeView === 'view') {
      openExternal(TENCENT_DOCS_FEEDBACK_VIEW_URL);
    } else {
      openExternal(archiveDoc?.docUrl || getVersionFeedbackDocUrl(selectedArchiveVersion));
    }
  };

  const handleToggleArchive = () => {
    triggerHaptic(5);
    if (activeView === 'archive') {
      setActiveView(lastTencentTab);
    } else {
      setActiveView('archive');
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[65] flex items-end justify-center animate-fade-in"
      style={{ backgroundColor: 'var(--backdrop)' }}
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="用户反馈"
    >
      <div
        className="w-full max-w-[430px] h-[90dvh] rounded-t-[30px] flex flex-col overflow-hidden animate-sheet-up"
        style={{
          backgroundColor: 'var(--surface)',
          boxShadow: 'var(--shadow-float)',
          borderTop: '1px solid var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle */}
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <span
            className="w-10 h-1 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
        </div>

        {/* Header */}
        <div className="px-4 pt-0.5 pb-2 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                color: 'var(--emerald)',
              }}
            >
              <MessageSquarePlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[17px] font-bold text-[var(--text)] leading-tight truncate">
                用户反馈
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] truncate tabular-nums">
                {versionTag} · 国内直连免梯子 · 实时同步
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭用户反馈"
            className="press-scale w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[var(--text-secondary)]"
            style={{ backgroundColor: 'var(--surface-subtle)' }}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Version Copy Strip */}
        <div className="px-4 pb-2.5 shrink-0">
          <div
            className="rounded-2xl px-3 py-2 flex items-center justify-between gap-2"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <span className="text-[12px] font-medium text-[var(--text-secondary)] truncate tabular-nums">
              当前版本 <strong className="text-[var(--text)]">{versionTag}</strong> · {platformLabel}
            </span>

            <button
              type="button"
              onClick={() => void handleCopyVersion()}
              className="press-scale shrink-0 inline-flex items-center gap-1 rounded-xl px-2.5 py-1 text-[11.5px] font-semibold transition-colors"
              style={{
                backgroundColor: copiedVersion
                  ? 'color-mix(in srgb, var(--emerald) 16%, var(--surface))'
                  : 'var(--surface)',
                color: copiedVersion ? 'var(--emerald)' : 'var(--text)',
                border: '1px solid var(--border-strong)',
              }}
            >
              {copiedVersion ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>复制版本号</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main 2-Tab Switcher (or Archive Return Header) */}
        <div className="px-4 pb-2.5 shrink-0">
          {activeView === 'archive' ? (
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleSelectTencentTab(lastTencentTab)}
                className="press-scale inline-flex items-center gap-1.5 rounded-xl px-3 min-h-[38px] text-[12.5px] font-semibold"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>返回腾讯文档</span>
              </button>
              <span className="text-[12px] font-semibold text-[var(--text-secondary)] truncate">
                GitHub 国内镜像存档
              </span>
            </div>
          ) : (
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                border: '1px solid var(--border)',
              }}
            >
              <button
                type="button"
                onClick={() => handleSelectTencentTab('form')}
                className="press-scale min-h-[38px] rounded-xl flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all"
                style={{
                  backgroundColor: activeView === 'form' ? 'var(--surface)' : 'transparent',
                  color: activeView === 'form' ? 'var(--text)' : 'var(--text-secondary)',
                  boxShadow: activeView === 'form' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>提交反馈</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectTencentTab('view')}
                className="press-scale min-h-[38px] rounded-xl flex items-center justify-center gap-1.5 text-[13px] font-semibold transition-all"
                style={{
                  backgroundColor: activeView === 'view' ? 'var(--surface)' : 'transparent',
                  color: activeView === 'view' ? 'var(--text)' : 'var(--text-secondary)',
                  boxShadow: activeView === 'view' ? 'var(--shadow-card)' : 'none',
                }}
              >
                <Table2 className="w-3.5 h-3.5" />
                <span>公开反馈</span>
              </button>
            </div>
          )}
        </div>

        {/* Main Content Viewport */}
        <div className="flex-1 min-h-0 relative overflow-hidden">
          {/* Tab 1: Embedded Tencent Docs Collection Form (kept mounted to preserve draft) */}
          <div
            className={activeView === 'form' ? 'w-full h-full relative' : 'hidden'}
            style={{ backgroundColor: 'var(--bg)' }}
          >
            {!formLoaded && (
              <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 px-6 text-center"
                style={{ backgroundColor: 'var(--surface)' }}
              >
                <Loader2 className="w-6 h-6 animate-spin text-[var(--emerald)]" />
                <p className="text-[13.5px] font-semibold text-[var(--text)]">
                  正在加载腾讯文档收集表…
                </p>
                <p className="text-[11.5px] text-[var(--text-tertiary)]">
                  国内直连免梯子，若长时间未显示可点底部「浏览器打开」
                </p>
              </div>
            )}
            <iframe
              key={`tencent-form-${formReloadKey}`}
              src={TENCENT_DOCS_FEEDBACK_FORM_URL}
              title="食刻用户反馈收集表"
              allow="clipboard-read; clipboard-write"
              referrerPolicy="no-referrer-when-downgrade"
              onLoad={() => setFormLoaded(true)}
              className="w-full h-full border-0 block bg-white"
            />
          </div>

          {/* Tab 2: Embedded Tencent Docs Public Grouped Smart Sheet (lazy mounted, kept alive) */}
          {(hasMountedView || activeView === 'view') && (
            <div
              className={activeView === 'view' ? 'w-full h-full relative' : 'hidden'}
              style={{ backgroundColor: 'var(--bg)' }}
            >
              {!viewLoaded && (
                <div
                  className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2.5 px-6 text-center"
                  style={{ backgroundColor: 'var(--surface)' }}
                >
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--emerald)]" />
                  <p className="text-[13.5px] font-semibold text-[var(--text)]">
                    正在加载公开反馈表格…
                  </p>
                  <p className="text-[11.5px] text-[var(--text-tertiary)]">
                    按版本号分组实时展示，支持点底部「浏览器打开」全屏浏览
                  </p>
                </div>
              )}
              <iframe
                key={`tencent-view-${viewReloadKey}`}
                src={TENCENT_DOCS_FEEDBACK_VIEW_URL}
                title="食刻公开用户反馈表格"
                allow="clipboard-read; clipboard-write"
                referrerPolicy="no-referrer-when-downgrade"
                onLoad={() => setViewLoaded(true)}
                className="w-full h-full border-0 block bg-white"
              />
            </div>
          )}

          {/* View 3: GitHub China-Mirror Markdown Archive */}
          {activeView === 'archive' && (
            <div className="w-full h-full flex flex-col min-h-0">
              {/* Version filter strip */}
              <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {versions.map((item) => {
                  const active = selectedArchiveVersion === item.version;
                  return (
                    <button
                      key={item.version}
                      type="button"
                      onClick={() => {
                        triggerHaptic(4);
                        setSelectedArchiveVersion(item.version);
                      }}
                      className="press-scale shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold tabular-nums transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      v{item.version}
                      {item.count > 0 ? ` (${item.count})` : ''}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Archive Entries */}
              <div className="flex-1 overflow-y-auto no-scrollbar px-4 pb-4 space-y-2.5">
                {isLoadingArchive ? (
                  <div className="py-14 flex flex-col items-center justify-center gap-2 text-[var(--text-secondary)]">
                    <Loader2 className="w-5 h-5 animate-spin text-[var(--emerald)]" />
                    <span className="text-[13px]">正在通过国内镜像读取存档…</span>
                  </div>
                ) : archiveError ? (
                  <div
                    className="rounded-2xl p-5 space-y-2.5 text-center"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <AlertCircle className="w-6 h-6 mx-auto text-[var(--danger)]" />
                    <p className="text-[13px] text-[var(--text-secondary)]">{archiveError}</p>
                    <button
                      type="button"
                      onClick={() => void loadArchiveDoc(selectedArchiveVersion, true)}
                      className="press-scale inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>重试读取</span>
                    </button>
                  </div>
                ) : parsedArchiveEntries.length === 0 ? (
                  <div
                    className="rounded-2xl p-7 text-center space-y-3"
                    style={{
                      backgroundColor: 'var(--surface-subtle)',
                      border: '1px dashed var(--border-strong)',
                    }}
                  >
                    <div
                      className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: 'var(--surface)' }}
                    >
                      <FileText className="w-5 h-5 text-[var(--text-tertiary)]" />
                    </div>
                    <div>
                      <p className="text-[14px] font-semibold text-[var(--text)] tabular-nums">
                        v{selectedArchiveVersion} 暂无 GitHub 存档记录
                      </p>
                      <p className="text-[12px] text-[var(--text-secondary)] mt-1">
                        最新实时反馈已统一收录在腾讯文档公开表格中
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTencentTab('form')}
                      className="press-scale inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>前往腾讯文档提交反馈</span>
                    </button>
                  </div>
                ) : (
                  parsedArchiveEntries.map((entry, idx) => (
                    <div
                      key={`${entry.heading}-${idx}`}
                      className="rounded-2xl p-3.5 space-y-1.5"
                      style={{
                        backgroundColor: 'var(--surface-subtle)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <p className="text-[13px] font-bold text-[var(--text)] leading-snug">
                        {entry.heading}
                      </p>
                      <div className="space-y-1 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                        {entry.lines.map((line, lineIdx) => (
                          <p key={lineIdx} className="break-words">
                            {line}
                          </p>
                        ))}
                      </div>
                    </div>
                  ))
                )}

                <button
                  type="button"
                  onClick={() => openExternal(getFeedbackRepoDocsUrl())}
                  className="press-scale w-full min-h-[42px] rounded-2xl text-[12.5px] font-semibold flex items-center justify-center gap-1.5 mt-2"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text-secondary)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <span>在 GitHub 查看所有版本存档目录</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Compact Action Bar */}
        <div
          className="px-3.5 pt-2.5 pb-3 pb-safe shrink-0"
          style={{
            backgroundColor: 'var(--surface)',
            borderTop: '1px solid var(--border)',
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleRefreshCurrent}
              className="press-scale min-h-[42px] rounded-xl px-2 text-[12px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
              }}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${
                  activeView === 'archive' && isLoadingArchive ? 'animate-spin' : ''
                }`}
              />
              <span className="truncate">刷新</span>
            </button>

            <button
              type="button"
              onClick={handleOpenExternalCurrent}
              className="press-scale min-h-[42px] rounded-xl px-2 text-[12px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor: 'var(--surface-subtle)',
                color: 'var(--text)',
                border: '1px solid var(--border)',
              }}
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">浏览器打开</span>
            </button>

            <button
              type="button"
              onClick={handleToggleArchive}
              className="press-scale min-h-[42px] rounded-xl px-2 text-[12px] font-semibold flex items-center justify-center gap-1"
              style={{
                backgroundColor:
                  activeView === 'archive'
                    ? 'color-mix(in srgb, var(--emerald) 14%, var(--surface-subtle))'
                    : 'var(--surface-subtle)',
                color: activeView === 'archive' ? 'var(--emerald)' : 'var(--text-secondary)',
                border: `1px solid ${
                  activeView === 'archive'
                    ? 'color-mix(in srgb, var(--emerald) 30%, var(--border))'
                    : 'var(--border)'
                }`,
              }}
            >
              <Archive className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {activeView === 'archive' ? '返回腾讯文档' : '历史存档'}
              </span>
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

export default FeedbackModal;
