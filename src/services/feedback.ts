import { Capacitor } from '@capacitor/core';
import { APP_VERSION } from './nutritionCalc';

export type FeedbackCategory = 'recognition' | 'bug' | 'feature' | 'food_db' | 'other';

export const FEEDBACK_CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  recognition: '识别不准',
  bug: 'Bug 反馈',
  feature: '功能建议',
  food_db: '补充食物库',
  other: '其他',
};

export interface FeedbackPayload {
  category: FeedbackCategory;
  content: string;
  contact?: string;
  version?: string;
  platform?: string;
}

export interface LocalFeedbackRecord {
  id: string;
  version: string;
  category: FeedbackCategory;
  content: string;
  contact?: string;
  createdAt: string;
  mode: 'direct' | 'github_issue';
  docUrl: string;
}

export interface FeedbackSubmitResult {
  ok: boolean;
  mode: 'direct' | 'github_issue';
  docUrl: string;
  issueUrl?: string;
  message: string;
}

const GITHUB_REPO = 'pluto10072/calsnap-food-calorie-app';
const FEEDBACK_HISTORY_STORAGE_KEY = 'calsnap_feedback_history';
const MAX_LOCAL_HISTORY = 20;
const DIRECT_SUBMIT_TIMEOUT_MS = 15000;
const PUBLIC_DOC_FETCH_TIMEOUT_MS = 10000;

function normalizeVersion(version?: string): string {
  const cleaned = (version ?? APP_VERSION).trim().replace(/^v/i, '');
  return /^\d+\.\d+\.\d+$/.test(cleaned) ? cleaned : APP_VERSION;
}

function getDirectFeedbackEndpoint(): string {
  const envEndpoint = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_FEEDBACK_ENDPOINT ?? ''
  ).trim();
  return envEndpoint;
}

function createFeedbackId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `fb_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `fb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getFeedbackRepoDocsUrl(): string {
  return `https://github.com/${GITHUB_REPO}/blob/main/docs/feedback/README.md`;
}

export function getVersionFeedbackDocUrl(version?: string): string {
  const v = normalizeVersion(version);
  return `https://github.com/${GITHUB_REPO}/blob/main/docs/feedback/v${v}.md`;
}

export function hasDirectFeedbackEndpoint(): boolean {
  return Boolean(getDirectFeedbackEndpoint());
}

export function getDetectedPlatformLabel(): string {
  try {
    if (Capacitor.isNativePlatform()) {
      const platform = Capacitor.getPlatform();
      if (platform === 'android') return 'Android App';
      if (platform === 'ios') return 'iOS App';
      return `${platform} App`;
    }
  } catch {
    // Fallback to browser detection
  }

  try {
    const isStandalone =
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(display-mode: standalone)').matches) ||
      Boolean(
        typeof navigator !== 'undefined' &&
          (navigator as unknown as { standalone?: boolean }).standalone
      );
    if (isStandalone) return 'Web PWA';

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    if (/Android/i.test(ua)) return 'Android Web';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS Web';
  } catch {
    // Ignore environment access issues
  }

  return 'Web 浏览器';
}

export function getLocalFeedbackHistory(): LocalFeedbackRecord[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is LocalFeedbackRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as LocalFeedbackRecord).id === 'string' &&
        typeof (item as LocalFeedbackRecord).content === 'string'
    );
  } catch {
    return [];
  }
}

function saveLocalFeedbackRecord(record: LocalFeedbackRecord): void {
  try {
    const existing = getLocalFeedbackHistory();
    const updated = [record, ...existing].slice(0, MAX_LOCAL_HISTORY);
    localStorage.setItem(FEEDBACK_HISTORY_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Ignore storage unavailability
  }
}

function buildPrefilledIssueUrl(params: {
  version: string;
  categoryLabel: string;
  content: string;
  contact: string;
  platform: string;
}): string {
  const firstLine = params.content.split(/\r?\n/)[0]?.trim() || '用户反馈';
  const snippet = firstLine.length > 42 ? `${firstLine.slice(0, 42)}…` : firstLine;
  const title = `[v${params.version}] [${params.categoryLabel}] ${snippet}`;

  const bodyLines = [
    `- 版本: v${params.version}`,
    `- 分类: ${params.categoryLabel}`,
    `- 平台: ${params.platform}`,
    `- 联系/昵称: ${params.contact || '匿名'}`,
    '',
    '### 反馈内容',
    '',
    params.content,
    '',
    '---',
    `> 由食刻 CalSnap v${params.version} 应用内反馈生成。点击下方 Submit new issue 后，系统将自动实时归档至 \`docs/feedback/v${params.version}.md\` 公开文档。`,
  ];

  const query = new URLSearchParams({
    labels: 'user-feedback',
    title,
    body: bodyLines.join('\n'),
  });

  return `https://github.com/${GITHUB_REPO}/issues/new?${query.toString()}`;
}

export async function submitUserFeedback(
  payload: FeedbackPayload
): Promise<FeedbackSubmitResult> {
  const content = payload.content.trim();
  if (content.length < 4) {
    throw new Error('请至少输入 4 个字的反馈内容');
  }
  if (content.length > 1500) {
    throw new Error('反馈内容请控制在 1500 字以内');
  }

  const category: FeedbackCategory =
    payload.category in FEEDBACK_CATEGORY_LABELS ? payload.category : 'other';
  const categoryLabel = FEEDBACK_CATEGORY_LABELS[category];
  const version = normalizeVersion(payload.version);
  const contact = (payload.contact ?? '').trim().slice(0, 100);
  const platform = (payload.platform ?? getDetectedPlatformLabel()).trim().slice(0, 60);
  const submittedAt = new Date().toISOString();
  const defaultDocUrl = getVersionFeedbackDocUrl(version);

  const endpoint = getDirectFeedbackEndpoint();

  // Path 1: Direct real-time serverless relay (no PAT in client!)
  if (endpoint) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DIRECT_SUBMIT_TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          version,
          category,
          categoryLabel,
          content,
          contact,
          platform,
          submittedAt,
        }),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        docUrl?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.error || `反馈提交失败（HTTP ${response.status}），请稍后重试`);
      }

      const finalDocUrl =
        typeof data.docUrl === 'string' && data.docUrl.trim() ? data.docUrl.trim() : defaultDocUrl;

      saveLocalFeedbackRecord({
        id: createFeedbackId(),
        version,
        category,
        content,
        contact: contact || undefined,
        createdAt: submittedAt,
        mode: 'direct',
        docUrl: finalDocUrl,
      });

      return {
        ok: true,
        mode: 'direct',
        docUrl: finalDocUrl,
        message: '反馈已实时同步到 GitHub 公开反馈文档！',
      };
    } catch (err) {
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          throw new Error('提交反馈超时，请检查网络后重试');
        }
        if (
          err.message.includes('Failed to fetch') ||
          err.message.includes('NetworkError') ||
          err.message.includes('Load failed')
        ) {
          throw new Error('无法连接反馈服务器，请检查网络连接后重试');
        }
        throw err;
      }
      throw new Error('提交反馈失败，请稍后重试');
    } finally {
      clearTimeout(timer);
    }
  }

  // Path 2: Zero-server out-of-the-box GitHub Issue + Actions auto-archive fallback
  const issueUrl = buildPrefilledIssueUrl({
    version,
    categoryLabel,
    content,
    contact,
    platform,
  });

  saveLocalFeedbackRecord({
    id: createFeedbackId(),
    version,
    category,
    content,
    contact: contact || undefined,
    createdAt: submittedAt,
    mode: 'github_issue',
    docUrl: defaultDocUrl,
  });

  return {
    ok: true,
    mode: 'github_issue',
    docUrl: defaultDocUrl,
    issueUrl,
    message: '已生成反馈表单，在打开的页面点击 Submit 后将自动实时归档至对应版本公开文档',
  };
}

export async function fetchPublicFeedbackDoc(
  version?: string
): Promise<{ exists: boolean; markdown: string; docUrl: string }> {
  const v = normalizeVersion(version);
  const docUrl = getVersionFeedbackDocUrl(v);
  const rawUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/docs/feedback/v${v}.md`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUBLIC_DOC_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(rawUrl, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 404) {
      return { exists: false, markdown: '', docUrl };
    }

    if (!response.ok) {
      throw new Error(`加载公开反馈失败（HTTP ${response.status}）`);
    }

    const markdown = await response.text();
    return { exists: true, markdown, docUrl };
  } catch (err) {
    if (err instanceof Error) {
      if (err.name === 'AbortError') {
        throw new Error('加载公开反馈超时，请检查网络连接后重试');
      }
      if (
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('Load failed')
      ) {
        throw new Error('暂时无法访问 GitHub 公开文档，请检查网络或点击下方按钮在浏览器查看');
      }
      throw err;
    }
    throw new Error('加载公开反馈失败，请稍后重试');
  } finally {
    clearTimeout(timer);
  }
}
