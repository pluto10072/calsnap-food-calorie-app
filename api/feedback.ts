/**
 * Lightweight Web Standard / Vercel Edge / Cloudflare serverless feedback relay.
 * Holds `GITHUB_FEEDBACK_TOKEN` strictly server-side (NEVER exposed to clients)
 * and supports:
 *   - GET ?ping=1                -> health check
 *   - GET ?version=1.4.2         -> live read docs/feedback/v1.4.2.md (zero CDN delay)
 *   - GET ?index=1               -> live read docs/feedback/README.md
 *   - GET ?action=latest-release -> proxy GitHub latest release for China-direct updates
 *   - POST JSON                  -> append sanitized user feedback to docs/feedback/v{version}.md
 */

export const config = {
  runtime: 'edge',
};

const DEFAULT_REPO = 'pluto10072/calsnap-food-calorie-app';
const VERSION_REGEX = /^\d+\.\d+\.\d+$/;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 6;

const CATEGORY_LABELS: Record<string, string> = {
  recognition: '识别不准',
  bug: 'Bug 反馈',
  feature: '功能建议',
  food_db: '补充食物库',
  other: '其他',
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

const ipSubmitBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const key = (ip || 'unknown').trim() || 'unknown';
  const now = Date.now();
  const recent = (ipSubmitBuckets.get(key) ?? []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipSubmitBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  ipSubmitBuckets.set(key, recent);
  return true;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
  });
}

function getEnv(name: string): string {
  const proc = (globalThis as unknown as { process?: { env?: Record<string, string | undefined> } })
    .process;
  return (proc?.env?.[name] ?? '').trim();
}

function encodeBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64.replace(/\s+/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

function sanitizeInline(text: string, maxLen: number): string {
  return text
    .replace(/\r?\n+/g, ' ')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/```/g, "'''")
    .replace(/\|/g, '\\|')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMarkdownBody(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/```/g, "'''")
    .split('\n')
    .map((line) => line.replace(/^(\s*)(#{1,6})(\s)/, '$1\\$2$3'))
    .join('\n')
    .trim();
}

function formatBeijingTimestamp(date = new Date()): string {
  const utcMs = date.getTime() + 8 * 60 * 60 * 1000;
  const bj = new Date(utcMs);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bj.getUTCDate()).padStart(2, '0');
  const hh = String(bj.getUTCHours()).padStart(2, '0');
  const mm = String(bj.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} (UTC+8)`;
}

function compareSemverDesc(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pb[i] ?? 0) !== (pa[i] ?? 0)) return (pb[i] ?? 0) - (pa[i] ?? 0);
  }
  return 0;
}

function githubHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CalSnap-Feedback-Relay',
    ...extra,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

interface GitHubContentResult {
  exists: boolean;
  sha?: string;
  content: string;
}

async function getRepoFile(
  repo: string,
  path: string,
  token: string
): Promise<GitHubContentResult> {
  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'GET',
    headers: githubHeaders(token),
  });

  if (res.status === 404) {
    return { exists: false, content: '' };
  }

  if (!res.ok) {
    throw new Error(`GitHub read failed (${res.status}) for ${path}`);
  }

  const data = (await res.json()) as { sha?: string; content?: string };
  return {
    exists: true,
    sha: data.sha,
    content: data.content ? decodeBase64Utf8(data.content) : '',
  };
}

async function putRepoFile(
  repo: string,
  path: string,
  content: string,
  message: string,
  token: string,
  sha?: string
): Promise<void> {
  const body: Record<string, string> = {
    message,
    content: encodeBase64Utf8(content),
  };
  if (sha) {
    body.sha = sha;
  }

  const res = await fetch(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    headers: githubHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });

  if (res.status === 409) {
    const conflictErr = new Error('CONFLICT_409') as Error & { code?: number };
    conflictErr.code = 409;
    throw conflictErr;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub commit failed (${res.status}): ${errText.slice(0, 160)}`);
  }
}

function buildVersionDocHeader(version: string): string {
  return [
    `# 食刻 CalSnap v${version} 用户反馈记录`,
    '',
    `> 本文件记录 **v${version}** 版本的公开用户反馈，由食刻 CalSnap 应用内反馈自动按版本号归档。`,
    '',
    '---',
    '',
  ].join('\n');
}

function countFeedbackEntries(markdown: string): number {
  const matches = markdown.match(/^###\s+/gm);
  return matches ? matches.length : 0;
}

function buildUpdatedReadme(existingReadme: string, version: string, entryCount: number): string {
  const versionMap = new Map<string, number>();

  const rowRegex = /^\|\s*`?v(\d+\.\d+\.\d+)`?\s*\|\s*(\d+)\s*\|/gm;
  let match: RegExpExecArray | null;
  while ((match = rowRegex.exec(existingReadme)) !== null) {
    versionMap.set(match[1], parseInt(match[2], 10) || 0);
  }
  versionMap.set(version, entryCount);

  const sortedVersions = Array.from(versionMap.keys()).sort(compareSemverDesc);
  const rows = sortedVersions.map(
    (v) => `| v${v} | ${versionMap.get(v) ?? 0} | [查看 v${v} 反馈](./v${v}.md) |`
  );

  return [
    '# 食刻 · CalSnap 公开用户反馈目录',
    '',
    '所有来自应用内 **「我的 → 用户反馈」** 及 GitHub Issues（标签 `user-feedback`）的建议、食库补充请求与问题报告，均按版本号公开归档在此目录中，方便追踪每个版本的持续优化。',
    '',
    '| 版本 | 反馈数 | 公开反馈文档 |',
    '| :--- | :---: | :--- |',
    ...rows,
    '',
  ].join('\n');
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(request: Request): Promise<Response> {
  const token = getEnv('GITHUB_FEEDBACK_TOKEN');
  const repo = getEnv('GITHUB_REPO') || DEFAULT_REPO;
  const url = new URL(request.url);
  const ping = url.searchParams.get('ping');
  const action = url.searchParams.get('action');
  const indexFlag = url.searchParams.get('index');
  const versionParam = (url.searchParams.get('version') ?? '').trim().replace(/^v/i, '');

  if (ping === '1' || ping === 'true') {
    return jsonResponse({
      ok: true,
      service: 'calsnap-feedback-relay-edge',
      repo,
      tokenConfigured: Boolean(token),
    });
  }

  if (action === 'latest-release') {
    try {
      const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        method: 'GET',
        headers: githubHeaders(token),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return jsonResponse(
          { ok: false, error: `获取最新版本失败（HTTP ${res.status}）` },
          res.status
        );
      }
      return jsonResponse(data, 200);
    } catch (err) {
      return jsonResponse(
        { ok: false, error: err instanceof Error ? err.message : '无法连接 GitHub Releases' },
        502
      );
    }
  }

  if (indexFlag === '1' || indexFlag === 'true') {
    const docUrl = `https://github.com/${repo}/blob/main/docs/feedback/README.md`;
    try {
      const file = await getRepoFile(repo, 'docs/feedback/README.md', token);
      return jsonResponse({ ok: true, exists: file.exists, markdown: file.content, docUrl }, 200);
    } catch (err) {
      return jsonResponse(
        { ok: false, error: err instanceof Error ? err.message : '读取公开反馈目录失败' },
        502
      );
    }
  }

  if (!VERSION_REGEX.test(versionParam)) {
    return jsonResponse({
      ok: true,
      service: 'calsnap-feedback-relay-edge',
      usage: 'GET ?ping=1 | ?version=1.4.2 | ?index=1 | ?action=latest-release, or POST JSON',
    });
  }

  const versionDocPath = `docs/feedback/v${versionParam}.md`;
  const docUrl = `https://github.com/${repo}/blob/main/${versionDocPath}`;
  try {
    const file = await getRepoFile(repo, versionDocPath, token);
    return jsonResponse(
      { ok: true, exists: file.exists, version: versionParam, markdown: file.content, docUrl },
      200
    );
  } catch (err) {
    return jsonResponse(
      { ok: false, error: err instanceof Error ? err.message : '读取公开反馈失败' },
      502
    );
  }
}

export async function POST(request: Request): Promise<Response> {
  const token = getEnv('GITHUB_FEEDBACK_TOKEN');
  if (!token) {
    return jsonResponse({ ok: false, error: '反馈服务未配置 GITHUB_FEEDBACK_TOKEN' }, 503);
  }

  const sourceIp =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip') ||
    'unknown';
  if (!checkRateLimit(sourceIp)) {
    return jsonResponse({ ok: false, error: '提交过于频繁，请几分钟后再试' }, 429);
  }

  const repo = getEnv('GITHUB_REPO') || DEFAULT_REPO;

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: '请求体必须为合法 JSON' }, 400);
  }

  const rawVersion =
    typeof payload.version === 'string' ? payload.version.trim().replace(/^v/i, '') : '';
  if (!VERSION_REGEX.test(rawVersion)) {
    return jsonResponse({ ok: false, error: '版本号格式无效（需为 X.Y.Z）' }, 400);
  }

  const rawCategory = typeof payload.category === 'string' ? payload.category.trim() : '';
  if (!(rawCategory in CATEGORY_LABELS)) {
    return jsonResponse({ ok: false, error: '反馈分类无效' }, 400);
  }
  const categoryLabel = CATEGORY_LABELS[rawCategory];

  const rawContent = typeof payload.content === 'string' ? payload.content.trim() : '';
  if (rawContent.length < 4 || rawContent.length > 1500) {
    return jsonResponse({ ok: false, error: '反馈内容长度需在 4 到 1500 字之间' }, 400);
  }

  const contact = typeof payload.contact === 'string' ? sanitizeInline(payload.contact, 100) : '';
  const platform =
    typeof payload.platform === 'string' ? sanitizeInline(payload.platform, 60) : '未知平台';
  const safeContent = sanitizeMarkdownBody(rawContent);
  const timestamp = formatBeijingTimestamp();

  const versionDocPath = `docs/feedback/v${rawVersion}.md`;
  const docUrl = `https://github.com/${repo}/blob/main/${versionDocPath}`;

  const entryBlock = [
    `### [${categoryLabel}] ${timestamp}`,
    '',
    `- **平台**：${platform || '未知平台'}`,
    `- **提交人**：${contact || '匿名用户'}`,
    '- **来源**：应用内直连反馈',
    '',
    safeContent,
    '',
    '---',
    '',
  ].join('\n');

  let finalDocContent = '';
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const existingDoc = await getRepoFile(repo, versionDocPath, token);
      const baseContent = existingDoc.exists
        ? existingDoc.content.trimEnd() + '\n\n'
        : buildVersionDocHeader(rawVersion);
      finalDocContent = baseContent + entryBlock;
      try {
        await putRepoFile(
          repo,
          versionDocPath,
          finalDocContent,
          `docs(feedback): add v${rawVersion} user feedback [skip ci]`,
          token,
          existingDoc.sha
        );
        break;
      } catch (err) {
        if ((err as { code?: number })?.code === 409 && attempt < 2) continue;
        throw err;
      }
    }

    try {
      const readmePath = 'docs/feedback/README.md';
      const existingReadme = await getRepoFile(repo, readmePath, token);
      const entryCount = countFeedbackEntries(finalDocContent);
      const nextReadme = buildUpdatedReadme(existingReadme.content, rawVersion, entryCount);
      if (nextReadme !== existingReadme.content) {
        await putRepoFile(
          repo,
          readmePath,
          nextReadme,
          `docs(feedback): update index for v${rawVersion} [skip ci]`,
          token,
          existingReadme.sha
        );
      }
    } catch {
      // Do not fail user feedback if README index update hits a transient race
    }

    return jsonResponse({ ok: true, version: rawVersion, docUrl, markdown: finalDocContent }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : '写入反馈文档失败';
    return jsonResponse({ ok: false, error: message }, 502);
  }
}

export default async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') return OPTIONS();
  if (request.method === 'GET') return GET(request);
  if (request.method === 'POST') return POST(request);
  return jsonResponse({ ok: false, error: 'Method Not Allowed' }, 405);
}
