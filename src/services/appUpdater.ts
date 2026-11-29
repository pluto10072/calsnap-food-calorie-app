import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { getDirectFeedbackEndpoint } from './feedback';
import { APP_VERSION } from './nutritionCalc';

export interface ReleaseUpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseTitle: string;
  releaseNotes: string;
  publishedAt: string;
  htmlUrl: string;
  apkUrl: string | null;
  apkSize: number;
  ipaUrl: string | null;
  ipaSize: number;
}

export interface DownloadProgressEvent {
  percent: number; // 0-100, or -1 if indeterminate
  downloadedBytes: number;
  totalBytes: number;
}

export interface NativeInstallResult {
  status: 'installing' | 'permission_required' | 'fallback_browser';
  filePath?: string;
}

interface AppUpdaterPluginInterface {
  downloadAndInstall(options: { url: string; version: string }): Promise<NativeInstallResult>;
  installDownloaded(): Promise<NativeInstallResult>;
  cancelDownload(): Promise<void>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (event: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

interface GitHubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GitHubLatestReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: GitHubReleaseAsset[];
}

const GITHUB_LATEST_RELEASE_URL =
  'https://api.github.com/repos/pluto10072/calsnap-food-calorie-app/releases/latest';
const FALLBACK_RELEASES_HTML_URL =
  'https://github.com/pluto10072/calsnap-food-calorie-app/releases/latest';
const CHINA_DOWNLOAD_PROXIES = ['https://gh-proxy.com/', 'https://ghfast.top/'];

const LAST_CHECK_STORAGE_KEY = 'calsnap_last_update_check';
const DISMISSED_VERSION_STORAGE_KEY = 'calsnap_dismissed_version';
const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const MEMORY_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RELEASE_FETCH_TIMEOUT_MS = 10000;

const AppUpdater = registerPlugin<AppUpdaterPluginInterface>('AppUpdater');

let cachedRelease: { info: ReleaseUpdateInfo; fetchedAt: number } | null = null;

function normalizeVersionTag(raw: string): string {
  return raw.trim().replace(/^v/i, '');
}

function parseSemverParts(raw: string): { core: [number, number, number]; prerelease: string } {
  const cleaned = normalizeVersionTag(raw);
  const [corePart, ...preParts] = cleaned.split('-');
  const nums = corePart.split('.').map((seg) => {
    const n = parseInt(seg.replace(/[^\d]/g, ''), 10);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  });
  return {
    core: [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0],
    prerelease: preParts.join('-').trim(),
  };
}

/**
 * Compares two semver strings (`"1.4.0"`, `"v1.3.0"`).
 * Returns `1` if `a > b`, `-1` if `a < b`, or `0` if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);

  for (let i = 0; i < 3; i++) {
    if (pa.core[i] > pb.core[i]) return 1;
    if (pa.core[i] < pb.core[i]) return -1;
  }

  if (!pa.prerelease && pb.prerelease) return 1;
  if (pa.prerelease && !pb.prerelease) return -1;
  if (pa.prerelease !== pb.prerelease) {
    return pa.prerelease > pb.prerelease ? 1 : -1;
  }

  return 0;
}

async function fetchReleasePayloadFromUrl(
  url: string,
  headers: Record<string, string>
): Promise<GitHubLatestReleasePayload> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RELEASE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error('暂未找到已发布的版本信息');
      }
      if (response.status === 403 || response.status === 429) {
        throw new Error('检查更新请求过于频繁，请稍后再试');
      }
      throw new Error(`检查更新失败（HTTP ${response.status}）`);
    }

    const payload = (await response.json()) as GitHubLatestReleasePayload;
    if (!payload || typeof payload.tag_name !== 'string') {
      throw new Error('更新元数据格式异常');
    }
    return payload;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches the latest published Release (China-direct relay first if configured,
 * with automatic fallback to official GitHub Releases API) and compares against `APP_VERSION`.
 */
export async function checkLatestRelease(force = false): Promise<ReleaseUpdateInfo> {
  if (!force && cachedRelease && Date.now() - cachedRelease.fetchedAt < MEMORY_CACHE_TTL_MS) {
    return { ...cachedRelease.info };
  }

  const relayEndpoint = getDirectFeedbackEndpoint();
  const candidates: Array<{ url: string; headers: Record<string, string> }> = [];
  if (relayEndpoint) {
    const sep = relayEndpoint.includes('?') ? '&' : '?';
    candidates.push({
      url: `${relayEndpoint}${sep}action=latest-release`,
      headers: {},
    });
  }
  candidates.push({
    url: GITHUB_LATEST_RELEASE_URL,
    headers: { Accept: 'application/vnd.github+json' },
  });

  let payload: GitHubLatestReleasePayload | null = null;
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      payload = await fetchReleasePayloadFromUrl(candidate.url, candidate.headers);
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (!payload) {
    if (lastError instanceof Error) {
      if (lastError.name === 'AbortError') {
        throw new Error('检查更新超时，请检查网络连接后重试');
      }
      if (
        lastError.message.includes('Failed to fetch') ||
        lastError.message.includes('NetworkError') ||
        lastError.message.includes('Load failed')
      ) {
        throw new Error('无法连接更新服务器，请检查当前网络后重试');
      }
      throw lastError;
    }
    throw new Error('检查更新失败，请稍后重试');
  }

  const rawTag = typeof payload.tag_name === 'string' ? payload.tag_name : '';
  const latestVersion = normalizeVersionTag(rawTag) || APP_VERSION;
  const currentVersion = normalizeVersionTag(APP_VERSION);
  const hasUpdate = compareSemver(latestVersion, currentVersion) > 0;

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const apkAsset = assets.find(
    (a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')
  );
  const ipaAsset = assets.find(
    (a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.ipa')
  );

  const info: ReleaseUpdateInfo = {
    currentVersion,
    latestVersion,
    hasUpdate,
    releaseTitle:
      typeof payload.name === 'string' && payload.name.trim()
        ? payload.name.trim()
        : `v${latestVersion}`,
    releaseNotes:
      typeof payload.body === 'string' && payload.body.trim()
        ? payload.body.trim()
        : '优化体验与稳定性修复。',
    publishedAt: typeof payload.published_at === 'string' ? payload.published_at : '',
    htmlUrl:
      typeof payload.html_url === 'string' && payload.html_url.trim()
        ? payload.html_url.trim()
        : FALLBACK_RELEASES_HTML_URL,
    apkUrl:
      typeof apkAsset?.browser_download_url === 'string' && apkAsset.browser_download_url.trim()
        ? apkAsset.browser_download_url.trim()
        : null,
    apkSize: typeof apkAsset?.size === 'number' && Number.isFinite(apkAsset.size) ? apkAsset.size : 0,
    ipaUrl:
      typeof ipaAsset?.browser_download_url === 'string' && ipaAsset.browser_download_url.trim()
        ? ipaAsset.browser_download_url.trim()
        : null,
    ipaSize: typeof ipaAsset?.size === 'number' && Number.isFinite(ipaAsset.size) ? ipaAsset.size : 0,
  };

  cachedRelease = { info, fetchedAt: Date.now() };
  return { ...info };
}

export function shouldAutoCheckUpdate(): boolean {
  try {
    const raw = localStorage.getItem(LAST_CHECK_STORAGE_KEY);
    if (!raw) return true;
    const lastChecked = parseInt(raw, 10);
    if (!Number.isFinite(lastChecked) || lastChecked <= 0) return true;
    return Date.now() - lastChecked >= AUTO_CHECK_INTERVAL_MS;
  } catch {
    return true;
  }
}

export function markUpdateCheckedNow(): void {
  try {
    localStorage.setItem(LAST_CHECK_STORAGE_KEY, String(Date.now()));
  } catch {
    // Ignore storage unavailability
  }
}

export function getDismissedUpdateVersion(): string | null {
  try {
    const raw = localStorage.getItem(DISMISSED_VERSION_STORAGE_KEY);
    const cleaned = raw ? normalizeVersionTag(raw) : '';
    return cleaned || null;
  } catch {
    return null;
  }
}

export function setDismissedUpdateVersion(version: string): void {
  try {
    const cleaned = normalizeVersionTag(version);
    if (cleaned) {
      localStorage.setItem(DISMISSED_VERSION_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(DISMISSED_VERSION_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function canUseNativeAndroidUpdater(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

function isPluginUnavailableError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /not implemented|UNIMPLEMENTED|plugin.*not.*available/i.test(err.message);
}

function isCancelledDownloadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /CANCELLED|已取消下载/i.test(err.message);
}

function buildApkDownloadCandidates(originalUrl: string): string[] {
  const trimmed = originalUrl.trim();
  if (!trimmed.startsWith('https://github.com/')) {
    return [trimmed];
  }
  // Prefer verified China-accessible mirrors first (Android OS cryptographically verifies
  // the APK release signature before allowing installation), then fall back to GitHub directly.
  return [...CHINA_DOWNLOAD_PROXIES.map((prefix) => `${prefix}${trimmed}`), trimmed];
}

export async function startNativeApkUpdate(
  url: string,
  version: string,
  onProgress?: (ev: DownloadProgressEvent) => void
): Promise<NativeInstallResult> {
  if (!canUseNativeAndroidUpdater() || !Capacitor.isPluginAvailable('AppUpdater')) {
    return { status: 'fallback_browser' };
  }

  let listener: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      listener = await AppUpdater.addListener('downloadProgress', (ev) => {
        onProgress({
          percent: typeof ev?.percent === 'number' ? ev.percent : -1,
          downloadedBytes: typeof ev?.downloadedBytes === 'number' ? ev.downloadedBytes : 0,
          totalBytes: typeof ev?.totalBytes === 'number' ? ev.totalBytes : 0,
        });
      });
    }

    const candidates = buildApkDownloadCandidates(url);
    const safeVersion = normalizeVersionTag(version) || 'latest';
    let lastErr: unknown = null;

    for (const candidateUrl of candidates) {
      try {
        const result = await AppUpdater.downloadAndInstall({
          url: candidateUrl,
          version: safeVersion,
        });

        if (
          result &&
          (result.status === 'installing' ||
            result.status === 'permission_required' ||
            result.status === 'fallback_browser')
        ) {
          return result;
        }

        return { status: 'installing', filePath: result?.filePath };
      } catch (err) {
        if (isPluginUnavailableError(err)) {
          return { status: 'fallback_browser' };
        }
        if (isCancelledDownloadError(err)) {
          throw err;
        }
        lastErr = err;
      }
    }

    throw lastErr instanceof Error ? lastErr : new Error('下载安装包失败，请检查网络后重试');
  } finally {
    if (listener) {
      try {
        await listener.remove();
      } catch {
        // Ignore listener teardown errors
      }
    }
  }
}

export async function retryInstallDownloadedApk(): Promise<NativeInstallResult> {
  if (!canUseNativeAndroidUpdater() || !Capacitor.isPluginAvailable('AppUpdater')) {
    return { status: 'fallback_browser' };
  }

  try {
    const result = await AppUpdater.installDownloaded();
    if (
      result &&
      (result.status === 'installing' ||
        result.status === 'permission_required' ||
        result.status === 'fallback_browser')
    ) {
      return result;
    }
    return { status: 'installing', filePath: result?.filePath };
  } catch (err) {
    if (isPluginUnavailableError(err)) {
      return { status: 'fallback_browser' };
    }
    throw err;
  }
}

export async function cancelNativeApkDownload(): Promise<void> {
  if (!canUseNativeAndroidUpdater() || !Capacitor.isPluginAvailable('AppUpdater')) {
    return;
  }

  try {
    await AppUpdater.cancelDownload();
  } catch {
    // Ignore cancellation errors if no download is active
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}
