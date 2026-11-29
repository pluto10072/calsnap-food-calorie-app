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
  markdown?: string;
  message: string;
}

export type FeedbackDocSource = 'relay' | 'mirror' | 'github';

export interface PublicFeedbackDocResult {
  exists: boolean;
  markdown: string;
  docUrl: string;
  source: FeedbackDocSource;
}

export interface FeedbackVersionSummary {
  version: string;
  count: number;
}

const GITHUB_REPO = 'pluto10072/calsnap-food-calorie-app';

export const TENCENT_DOCS_FEEDBACK_FORM_URL =
  'https://docs.qq.com/smartsheet/form/ZosNFBVwakEE%2Ft00i2h%2FvKkfv6';
export const TENCENT_DOCS_FEEDBACK_VIEW_URL =
  'https://docs.qq.com/smartsheet/DWm9zTkZCVndha0VF';

const FEEDBACK_HISTORY_STORAGE_KEY = 'calsnap_feedback_history';
const LAST_SUBMIT_AT_KEY = 'calsnap_feedback_last_submit_at';
const MAX_LOCAL_HISTORY = 20;
const SUBMIT_COOLDOWN_MS = 10_000;
const DIRECT_SUBMIT_TIMEOUT_MS = 18_000;
const RELAY_FETCH_TIMEOUT_MS = 7_500;
const MIRROR_WAVE_TIMEOUT_MS = 7_500;

function normalizeVersion(version?: string): string {
  const cleaned = (version ?? APP_VERSION).trim().replace(/^v/i, '');
  return /^\d+\.\d+\.\d+$/.test(cleaned) ? cleaned : APP_VERSION;
}

function compareSemverDesc(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pb[i] ?? 0) !== (pa[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  }
  return 0;
}

export function getDirectFeedbackEndpoint(): string {
  const envEndpoint = (
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_FEEDBACK_ENDPOINT ?? ''
  ).trim();
  return envEndpoint.replace(/\/+$/, '');
}

function buildEndpointQueryUrl(endpoint: string, params: Record<string, string>): string {
  const sep = endpoint.includes('?') ? '&' : '?';
  const qs = new URLSearchParams(params).toString();
  return `${endpoint}${sep}${qs}`;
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

  try {
    const lastSubmit = parseInt(localStorage.getItem(LAST_SUBMIT_AT_KEY) || '0', 10);
    if (Number.isFinite(lastSubmit) && Date.now() - lastSubmit < SUBMIT_COOLDOWN_MS) {
      throw new Error('提交太快啦，请稍等几秒再试');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('提交太快')) throw err;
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

  // Path 1: China-direct zero-login serverless relay (NO GitHub token in client!)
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
        markdown?: string;
        error?: string;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.error || `反馈提交失败（HTTP ${response.status}），请稍后重试`);
      }

      const finalDocUrl =
        typeof data.docUrl === 'string' && data.docUrl.trim() ? data.docUrl.trim() : defaultDocUrl;

      try {
        localStorage.setItem(LAST_SUBMIT_AT_KEY, String(Date.now()));
      } catch {
        // Ignore storage unavailability
      }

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
        markdown: typeof data.markdown === 'string' ? data.markdown : undefined,
        message: `反馈已实时上传并归档至 v${version} 公开反馈文档！`,
      };
    } catch (err) {
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          throw new Error('提交反馈超时，请检查网络连接后重试');
        }
        if (
          err.message.includes('Failed to fetch') ||
          err.message.includes('NetworkError') ||
          err.message.includes('Load failed')
        ) {
          throw new Error('无法连接反馈服务器，请检查当前网络后重试');
        }
        throw err;
      }
      throw new Error('提交反馈失败，请稍后重试');
    } finally {
      clearTimeout(timer);
    }
  }

  // Path 2: Fallback prefilled GitHub Issue when relay endpoint is not configured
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

interface MirrorCandidate {
  url: string;
  source: FeedbackDocSource;
}

function buildRepoFileMirrorWaves(repoRelativePath: string): MirrorCandidate[][] {
  const cleanPath = repoRelativePath.replace(/^\/+/, '');
  const rawGitHubUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/${cleanPath}`;

  // Wave 1: Verified China-direct near-realtime raw proxies (HTTP 200 + CORS: *)
  const wave1: MirrorCandidate[] = [
    { url: `https://gh-proxy.com/${rawGitHubUrl}`, source: 'mirror' },
    { url: `https://ghfast.top/${rawGitHubUrl}`, source: 'mirror' },
  ];

  // Wave 2: Verified China-accessible jsDelivr multi-edge CDN nodes (HTTP 200 + CORS: *)
  const wave2: MirrorCandidate[] = [
    { url: `https://cdn.jsdelivr.net/gh/${GITHUB_REPO}@main/${cleanPath}`, source: 'mirror' },
    { url: `https://fastly.jsdelivr.net/gh/${GITHUB_REPO}@main/${cleanPath}`, source: 'mirror' },
    { url: `https://testingcf.jsdelivr.net/gh/${GITHUB_REPO}@main/${cleanPath}`, source: 'mirror' },
    { url: `https://gcore.jsdelivr.net/gh/${GITHUB_REPO}@main/${cleanPath}`, source: 'mirror' },
  ];

  // Wave 3: Direct GitHub raw (VPN / overseas fallback)
  const wave3: MirrorCandidate[] = [{ url: rawGitHubUrl, source: 'github' }];

  return [wave1, wave2, wave3];
}

function looksLikeValidMarkdownDoc(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  // Guard against proxy/CDN returning an HTML error or block page with HTTP 200
  if (/^<!doctype\s+html|^<html\b/i.test(trimmed)) return false;
  return trimmed.includes('#') || trimmed.includes('食刻') || trimmed.includes('CalSnap');
}

type CandidateOutcome =
  | { kind: 'ok'; markdown: string; source: FeedbackDocSource }
  | { kind: 'not_found'; source: FeedbackDocSource }
  | { kind: 'error'; reason: string };

async function fetchSingleCandidate(
  candidate: MirrorCandidate,
  timeoutMs: number
): Promise<CandidateOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(candidate.url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (response.status === 404) {
      return { kind: 'not_found', source: candidate.source };
    }

    if (!response.ok) {
      return { kind: 'error', reason: `HTTP ${response.status}` };
    }

    const text = await response.text();
    if (!looksLikeValidMarkdownDoc(text)) {
      return { kind: 'error', reason: '非预期文档内容' };
    }

    return { kind: 'ok', markdown: text, source: candidate.source };
  } catch (err) {
    return {
      kind: 'error',
      reason: err instanceof Error ? err.message : 'network error',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function raceMirrorWave(
  candidates: MirrorCandidate[],
  timeoutMs: number
): Promise<CandidateOutcome> {
  if (candidates.length === 0) {
    return { kind: 'error', reason: 'empty wave' };
  }

  return new Promise((resolve) => {
    let pending = candidates.length;
    let resolved = false;
    let notFoundSource: FeedbackDocSource | null = null;
    let lastError = '网络请求失败';

    for (const candidate of candidates) {
      void fetchSingleCandidate(candidate, timeoutMs).then((outcome) => {
        if (resolved) return;

        if (outcome.kind === 'ok') {
          resolved = true;
          resolve(outcome);
          return;
        }

        if (outcome.kind === 'not_found') {
          notFoundSource = outcome.source;
        } else {
          lastError = outcome.reason;
        }

        pending -= 1;
        if (pending === 0 && !resolved) {
          resolved = true;
          if (notFoundSource) {
            resolve({ kind: 'not_found', source: notFoundSource });
          } else {
            resolve({ kind: 'error', reason: lastError });
          }
        }
      });
    }
  });
}

async function fetchDocFromRelay(
  params: Record<string, string>,
  fallbackDocUrl: string
): Promise<PublicFeedbackDocResult | null> {
  const endpoint = getDirectFeedbackEndpoint();
  if (!endpoint) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RELAY_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(buildEndpointQueryUrl(endpoint, params), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;

    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      exists?: boolean;
      markdown?: string;
      docUrl?: string;
    } | null;

    if (!data || !data.ok) return null;

    return {
      exists: Boolean(data.exists),
      markdown: typeof data.markdown === 'string' ? data.markdown : '',
      docUrl:
        typeof data.docUrl === 'string' && data.docUrl.trim() ? data.docUrl.trim() : fallbackDocUrl,
      source: 'relay',
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRepoMarkdownWithChinaMirrors(
  repoRelativePath: string,
  docUrl: string,
  relayParams?: Record<string, string>
): Promise<PublicFeedbackDocResult> {
  // 1. Prefer China-direct relay first (zero CDN cache delay, live straight from GitHub API)
  if (relayParams) {
    const relayResult = await fetchDocFromRelay(relayParams, docUrl);
    if (relayResult) {
      return relayResult;
    }
  }

  // 2. Race China-direct mirror waves (gh-proxy/ghfast -> jsDelivr CDN -> raw.githubusercontent.com)
  const waves = buildRepoFileMirrorWaves(repoRelativePath);
  let sawNotFound: FeedbackDocSource | null = null;

  for (const wave of waves) {
    const outcome = await raceMirrorWave(wave, MIRROR_WAVE_TIMEOUT_MS);
    if (outcome.kind === 'ok') {
      return {
        exists: true,
        markdown: outcome.markdown,
        docUrl,
        source: outcome.source,
      };
    }
    if (outcome.kind === 'not_found') {
      sawNotFound = outcome.source;
    }
  }

  if (sawNotFound) {
    return {
      exists: false,
      markdown: '',
      docUrl,
      source: sawNotFound,
    };
  }

  throw new Error('暂时无法同步公开反馈，请检查当前网络连接后重试');
}

export async function fetchPublicFeedbackDoc(
  version?: string
): Promise<PublicFeedbackDocResult> {
  const v = normalizeVersion(version);
  const docUrl = getVersionFeedbackDocUrl(v);
  return fetchRepoMarkdownWithChinaMirrors(`docs/feedback/v${v}.md`, docUrl, { version: v });
}

export function parseFeedbackIndexVersions(markdown: string): FeedbackVersionSummary[] {
  const map = new Map<string, number>();
  const rowRegex = /^\|\s*`?v(\d+\.\d+\.\d+)`?\s*\|\s*(\d+)\s*\|/gm;
  let match: RegExpExecArray | null;
  while ((match = rowRegex.exec(markdown)) !== null) {
    map.set(match[1], parseInt(match[2], 10) || 0);
  }

  const current = normalizeVersion(APP_VERSION);
  if (!map.has(current)) {
    map.set(current, 0);
  }

  return Array.from(map.entries())
    .sort((a, b) => compareSemverDesc(a[0], b[0]))
    .map(([version, count]) => ({ version, count }));
}

export async function fetchPublicFeedbackVersions(): Promise<FeedbackVersionSummary[]> {
  const fallback: FeedbackVersionSummary[] = [{ version: normalizeVersion(APP_VERSION), count: 0 }];
  try {
    const res = await fetchRepoMarkdownWithChinaMirrors(
      'docs/feedback/README.md',
      getFeedbackRepoDocsUrl(),
      { index: '1' }
    );
    if (!res.exists || !res.markdown) return fallback;
    const parsed = parseFeedbackIndexVersions(res.markdown);
    return parsed.length > 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}
