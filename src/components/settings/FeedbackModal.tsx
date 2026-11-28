import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  FEEDBACK_CATEGORY_LABELS,
  fetchPublicFeedbackDoc,
  getDetectedPlatformLabel,
  getFeedbackRepoDocsUrl,
  getLocalFeedbackHistory,
  getVersionFeedbackDocUrl,
  hasDirectFeedbackEndpoint,
  submitUserFeedback,
  type FeedbackCategory,
  type FeedbackSubmitResult,
  type LocalFeedbackRecord,
} from '../../services/feedback';
import { APP_VERSION } from '../../services/nutritionCalc';

export interface FeedbackModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ModalTab = 'submit' | 'public';

const CATEGORY_ORDER: FeedbackCategory[] = [
  'recognition',
  'bug',
  'feature',
  'food_db',
  'other',
];

const MAX_FEEDBACK_CHARS = 1500;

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
    // Skip top-level H1 doc title and intro quote before first entry
    if (trimmed.startsWith('# ')) continue;

    if (/^#{2,3}\s+/.test(trimmed)) {
      const heading = cleanInlineMarkdown(trimmed.replace(/^#{2,3}\s+/, ''));
      // Skip empty placeholder section titles if any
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

function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso.slice(0, 16);
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${m}-${d} ${hh}:${mm}`;
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({ isOpen, onClose }) => {
  const { showToast, triggerHaptic } = useApp();

  const [activeTab, setActiveTab] = useState<ModalTab>('submit');
  const [category, setCategory] = useState<FeedbackCategory>('recognition');
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<FeedbackSubmitResult | null>(null);

  const [history, setHistory] = useState<LocalFeedbackRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  const [isLoadingPublic, setIsLoadingPublic] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [publicDoc, setPublicDoc] = useState<{
    exists: boolean;
    markdown: string;
    docUrl: string;
  } | null>(null);

  const platformLabel = useMemo(() => getDetectedPlatformLabel(), []);
  const isDirectMode = useMemo(() => hasDirectFeedbackEndpoint(), []);

  useEffect(() => {
    if (!isOpen) return;
    setHistory(getLocalFeedbackHistory());
    setSubmitError(null);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const loadPublicDoc = useCallback(async () => {
    setIsLoadingPublic(true);
    setPublicError(null);
    try {
      const res = await fetchPublicFeedbackDoc(APP_VERSION);
      setPublicDoc(res);
    } catch (err) {
      setPublicError(
        err instanceof Error ? err.message : '拉取公开反馈失败，请检查网络后重试'
      );
    } finally {
      setIsLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeTab === 'public') {
      void loadPublicDoc();
    }
  }, [activeTab, isOpen, loadPublicDoc]);

  const parsedEntries = useMemo(
    () => (publicDoc?.exists ? parsePublicFeedbackMarkdown(publicDoc.markdown) : []),
    [publicDoc]
  );

  if (!isOpen) return null;

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (trimmed.length < 4) {
      setSubmitError('请至少输入 4 个字的反馈内容，方便我们定位与改进');
      return;
    }
    if (trimmed.length > MAX_FEEDBACK_CHARS) {
      setSubmitError(`反馈内容请控制在 ${MAX_FEEDBACK_CHARS} 字以内`);
      return;
    }
    if (isSubmitting) return;

    setSubmitError(null);
    setIsSubmitting(true);
    triggerHaptic(10);

    try {
      const result = await submitUserFeedback({
        category,
        content: trimmed,
        contact: contact.trim() || undefined,
        version: APP_VERSION,
        platform: platformLabel,
      });

      setLastResult(result);
      setHistory(getLocalFeedbackHistory());

      if (result.mode === 'direct') {
        setContent('');
        triggerHaptic([10, 25, 10]);
        showToast(result.message || '反馈已实时同步到 GitHub 公开文档！', 'success');
      } else {
        setContent('');
        if (result.issueUrl) {
          openExternal(result.issueUrl);
        }
        showToast(
          result.message || '已打开反馈提交页，确认提交后将自动归档至公开文档',
          'info'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '提交失败，请稍后重试';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const versionDocUrl = publicDoc?.docUrl || getVersionFeedbackDocUrl(APP_VERSION);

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
        className="w-full max-w-[420px] max-h-[88dvh] rounded-t-[30px] flex flex-col overflow-hidden animate-sheet-up"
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
        <div className="px-5 pt-1 pb-2.5 flex items-center justify-between gap-2 shrink-0">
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
              <p className="text-[11.5px] text-[var(--text-secondary)] truncate tabular-nums">
                v{APP_VERSION} · 按版本归档公开文档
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

        {/* 2-Tab Pill Switcher */}
        <div className="px-5 pb-3 shrink-0">
          <div
            className="grid grid-cols-2 gap-1 p-1 rounded-2xl"
            style={{
              backgroundColor: 'var(--surface-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setActiveTab('submit');
              }}
              className="press-scale min-h-[40px] rounded-xl text-[13px] font-semibold transition-all"
              style={{
                backgroundColor: activeTab === 'submit' ? 'var(--surface)' : 'transparent',
                color: activeTab === 'submit' ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'submit' ? 'var(--shadow-card)' : 'none',
              }}
            >
              提交反馈
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic(5);
                setActiveTab('public');
              }}
              className="press-scale min-h-[40px] rounded-xl text-[13px] font-semibold transition-all tabular-nums"
              style={{
                backgroundColor: activeTab === 'public' ? 'var(--surface)' : 'transparent',
                color: activeTab === 'public' ? 'var(--text)' : 'var(--text-secondary)',
                boxShadow: activeTab === 'public' ? 'var(--shadow-card)' : 'none',
              }}
            >
              v{APP_VERSION} 公开反馈
            </button>
          </div>
        </div>

        {/* Body */}
        {activeTab === 'submit' ? (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="flex-1 min-h-0 flex flex-col"
          >
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-4 space-y-4">
              {/* Compact Version & Platform Info Bar */}
              <div
                className="rounded-2xl px-3.5 py-2.5 space-y-1"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  border: '1px solid var(--border)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="font-semibold text-[var(--text)] tabular-nums">
                    当前版本 v{APP_VERSION} · {platformLabel}
                  </span>
                  <span
                    className="shrink-0 text-[10.5px] font-semibold px-2 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--emerald) 14%, transparent)',
                      color: 'var(--emerald)',
                    }}
                  >
                    {isDirectMode ? '实时直传' : '自动归档'}
                  </span>
                </div>
                <p className="text-[11.5px] text-[var(--text-tertiary)]">
                  反馈将按版本号归档至 GitHub 公开反馈文档
                </p>
              </div>

              {/* 5 Category Pills */}
              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  反馈分类
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_ORDER.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          triggerHaptic(4);
                          setCategory(cat);
                        }}
                        className="press-scale min-h-[36px] rounded-xl px-3 text-[12.5px] font-semibold transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--surface-subtle)',
                          color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                        }}
                      >
                        {FEEDBACK_CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Multi-line Feedback Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-[var(--text-secondary)]">
                    详细描述 *
                  </label>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{
                      color:
                        content.length > MAX_FEEDBACK_CHARS
                          ? 'var(--danger)'
                          : 'var(--text-tertiary)',
                    }}
                  >
                    {content.length} / {MAX_FEEDBACK_CHARS}
                  </span>
                </div>
                <textarea
                  rows={4}
                  maxLength={MAX_FEEDBACK_CHARS}
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  placeholder="例如：某道菜热量偏差、希望补充某食物、界面操作问题..."
                  className="w-full rounded-2xl p-3.5 text-[14px] leading-relaxed outline-none resize-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border-strong)',
                  }}
                />
              </div>

              {/* Optional Contact / Nickname */}
              <div className="space-y-1.5">
                <label className="block text-[12px] font-semibold text-[var(--text-secondary)]">
                  昵称或联系方式
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="昵称或联系方式（选填，将公开展示）"
                  className="w-full min-h-[44px] rounded-2xl px-3.5 text-[13.5px] outline-none"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    color: 'var(--text)',
                    border: '1px solid var(--border)',
                  }}
                />
              </div>

              {/* Inline Error */}
              {submitError && (
                <div
                  className="rounded-2xl px-3.5 py-2.5 flex items-start gap-2 text-[12.5px]"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--danger) 12%, transparent)',
                    color: 'var(--danger)',
                  }}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Post-Submit Confirmation Card */}
              {lastResult && (
                <div
                  className="rounded-2xl p-3.5 space-y-2.5 animate-fade-in"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--emerald) 11%, var(--surface-subtle))',
                    border: '1px solid color-mix(in srgb, var(--emerald) 28%, var(--border))',
                  }}
                >
                  <div className="flex items-start gap-2 text-[12.5px] text-[var(--text)] leading-relaxed">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--emerald)] mt-0.5" />
                    <span>{lastResult.message}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {lastResult.mode === 'github_issue' && lastResult.issueUrl && (
                      <button
                        type="button"
                        onClick={() => openExternal(lastResult.issueUrl!)}
                        className="press-scale inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[12px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-fg)',
                        }}
                      >
                        <span>重新打开提交页</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => openExternal(lastResult.docUrl)}
                      className="press-scale inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[12px] font-semibold tabular-nums"
                      style={{
                        backgroundColor: 'var(--surface)',
                        color: 'var(--emerald)',
                        border: '1px solid var(--border-strong)',
                      }}
                    >
                      <span>查看 v{APP_VERSION} 公开文档</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              )}

              {/* Local Submitted History (Collapsible) */}
              {history.length > 0 && (
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(4);
                      setShowHistory((v) => !v);
                    }}
                    className="w-full min-h-[42px] px-3.5 flex items-center justify-between text-[12.5px] font-semibold text-[var(--text-secondary)]"
                  >
                    <span className="tabular-nums">我提交过的反馈（{history.length}）</span>
                    {showHistory ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showHistory && (
                    <div
                      className="px-3.5 pb-3 pt-2 space-y-2"
                      style={{ borderTop: '1px solid var(--border)' }}
                    >
                      {history.slice(0, 6).map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl p-2.5 space-y-1 text-[12px]"
                          style={{ backgroundColor: 'var(--surface)' }}
                        >
                          <div className="flex items-center justify-between gap-2 tabular-nums">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="px-1.5 py-0.5 rounded-md text-[10.5px] font-semibold shrink-0"
                                style={{
                                  backgroundColor: 'var(--surface-subtle)',
                                  color: 'var(--text)',
                                }}
                              >
                                v{item.version}
                              </span>
                              <span className="text-[11px] font-medium text-[var(--emerald)] truncate">
                                {FEEDBACK_CATEGORY_LABELS[item.category]}
                              </span>
                            </div>
                            <span className="text-[10.5px] text-[var(--text-tertiary)] shrink-0">
                              {formatShortTime(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-[var(--text-secondary)] line-clamp-2 leading-snug">
                            {item.content}
                          </p>
                          <button
                            type="button"
                            onClick={() => openExternal(item.docUrl)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--emerald)]"
                          >
                            <span>查看对应版本文档</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Submit CTA */}
            <div
              className="px-5 pt-3 pb-4 pb-safe shrink-0"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <button
                type="submit"
                disabled={isSubmitting || content.trim().length < 4}
                className="press-scale w-full min-h-[50px] rounded-2xl text-[15px] font-bold flex items-center justify-center gap-2 transition-opacity disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>提交中…</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>提交反馈</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          /* Tab 2: Public Version Feedback Doc Viewer */
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="px-5 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[12px] font-medium text-[var(--text-secondary)] tabular-nums">
                docs/feedback/v{APP_VERSION}.md
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={isLoadingPublic}
                  onClick={() => {
                    triggerHaptic(5);
                    void loadPublicDoc();
                  }}
                  aria-label="刷新公开反馈"
                  className="press-scale w-8 h-8 rounded-xl flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-45"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPublic ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => openExternal(versionDocUrl)}
                  aria-label="在 GitHub 打开当前版本反馈文档"
                  className="press-scale px-2.5 h-8 rounded-xl text-[11.5px] font-semibold inline-flex items-center gap-1 text-[var(--text-secondary)]"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  <span>原文</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-4 space-y-2.5">
              {isLoadingPublic ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-[var(--text-secondary)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[var(--emerald)]" />
                  <span className="text-[13px]">正在同步 GitHub 公开反馈…</span>
                </div>
              ) : publicError ? (
                <div
                  className="rounded-2xl p-4 space-y-2.5 text-center"
                  style={{
                    backgroundColor: 'var(--surface-subtle)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <AlertCircle className="w-6 h-6 mx-auto text-[var(--danger)]" />
                  <p className="text-[13px] text-[var(--text-secondary)]">{publicError}</p>
                  <button
                    type="button"
                    onClick={() => void loadPublicDoc()}
                    className="press-scale inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>重试加载</span>
                  </button>
                </div>
              ) : parsedEntries.length === 0 ? (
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
                      v{APP_VERSION} 暂时还没有公开反馈
                    </p>
                    <p className="text-[12px] text-[var(--text-secondary)] mt-1">
                      遇到识别偏差或想补充食物，欢迎提交第一条反馈！
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('submit')}
                    className="press-scale inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-semibold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    <span>立即写一条反馈</span>
                  </button>
                </div>
              ) : (
                parsedEntries.map((entry, idx) => (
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
            </div>

            {/* Bottom GitHub Repo Docs Link */}
            <div
              className="px-5 pt-3 pb-4 pb-safe shrink-0"
              style={{ borderTop: '1px solid var(--border)' }}
            >
              <button
                type="button"
                onClick={() => openExternal(getFeedbackRepoDocsUrl())}
                className="press-scale w-full min-h-[48px] rounded-2xl text-[13.5px] font-semibold flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  color: 'var(--text)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                <span>在 GitHub 查看所有版本公开反馈</span>
                <ExternalLink className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') {
    return modalContent;
  }

  return createPortal(modalContent, document.body);
};

export default FeedbackModal;
