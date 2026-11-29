/**
 * 食刻 · CalSnap 用户反馈中转云函数（Laf / Sealos 专用版，零依赖）
 * -------------------------------------------------------------------
 * 部署步骤：
 *   1. 登录 https://laf.run（或 Sealos 云开发），新建一个免费应用
 *   2. 在左侧「环境变量」中添加：
 *      GITHUB_FEEDBACK_TOKEN = 你的 GitHub Fine-Grained PAT（仅授权本仓库 Contents: Read and write）
 *   3. 在左侧「云函数」新建函数，名称填 `feedback`，勾选 GET / POST / OPTIONS，粘贴本文件代码并点击「发布」
 *   4. 复制右侧生成的国内直连地址：https://<你的AppID>.laf.run/feedback
 */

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

const ipSubmitBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string): boolean {
  const key = (ip || 'unknown').trim() || 'unknown';
  const now = Date.now();
  const recent = (ipSubmitBuckets.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipSubmitBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  ipSubmitBuckets.set(key, recent);
  return true;
}

function sanitizeInline(text: unknown, maxLen: number): string {
  return String(text ?? '')
    .replace(/\r?\n+/g, ' ')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/```/g, "'''")
    .replace(/\|/g, '\\|')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMarkdownBody(text: unknown): string {
  return String(text ?? '')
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
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000);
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
    'User-Agent': 'CalSnap-Feedback-Relay-Laf',
    ...extra,
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function fetchWithRetry(url: string, init: RequestInit, retries = 2): Promise<Response> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('连接 GitHub API 超时');
}

async function getRepoFile(repo: string, path: string, token: string) {
  const res = await fetchWithRetry(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'GET',
    headers: githubHeaders(token),
  });
  if (res.status === 404) return { exists: false, content: '', sha: undefined as string | undefined };
  if (!res.ok) throw new Error(`GitHub read failed (${res.status}) for ${path}`);
  const data = (await res.json()) as { sha?: string; content?: string };
  const content = data.content
    ? Buffer.from(data.content.replace(/\s+/g, ''), 'base64').toString('utf8')
    : '';
  return { exists: true, content, sha: data.sha };
}

async function putRepoFile(
  repo: string,
  path: string,
  content: string,
  message: string,
  token: string,
  sha?: string
) {
  const body: Record<string, string> = {
    message,
    content: Buffer.from(content, 'utf8').toString('base64'),
  };
  if (sha) body.sha = sha;

  const res = await fetchWithRetry(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'PUT',
    headers: githubHeaders(token, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
  });
  if (res.status === 409) {
    const err = new Error('CONFLICT_409') as Error & { code?: number };
    err.code = 409;
    throw err;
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
  while ((match = rowRegex.exec(existingReadme || '')) !== null) {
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function (ctx: any) {
  const res = ctx.response;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');

  const method = String(ctx.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  const token = String(process.env.GITHUB_FEEDBACK_TOKEN || '').trim();
  const repo = String(process.env.GITHUB_REPO || DEFAULT_REPO).trim() || DEFAULT_REPO;
  const query = (ctx.query || {}) as Record<string, string | undefined>;

  if (method === 'GET') {
    if (query.ping === '1' || query.ping === 'true') {
      return {
        ok: true,
        service: 'calsnap-feedback-relay-laf',
        repo,
        tokenConfigured: Boolean(token),
      };
    }

    if (query.action === 'latest-release') {
      try {
        const ghRes = await fetchWithRetry(`https://api.github.com/repos/${repo}/releases/latest`, {
          method: 'GET',
          headers: githubHeaders(token),
        });
        const data = await ghRes.json().catch(() => ({}));
        if (!ghRes.ok) {
          res.status(ghRes.status);
          return { ok: false, error: `获取最新版本失败（HTTP ${ghRes.status}）` };
        }
        return data;
      } catch (err) {
        res.status(502);
        return { ok: false, error: err instanceof Error ? err.message : '无法连接 GitHub Releases' };
      }
    }

    if (query.index === '1' || query.index === 'true') {
      const docUrl = `https://github.com/${repo}/blob/main/docs/feedback/README.md`;
      try {
        const file = await getRepoFile(repo, 'docs/feedback/README.md', token);
        return { ok: true, exists: file.exists, markdown: file.content, docUrl };
      } catch (err) {
        res.status(502);
        return { ok: false, error: err instanceof Error ? err.message : '读取公开反馈目录失败' };
      }
    }

    const rawVersion = String(query.version || '').trim().replace(/^v/i, '');
    if (!VERSION_REGEX.test(rawVersion)) {
      return {
        ok: true,
        service: 'calsnap-feedback-relay-laf',
        usage: 'GET ?ping=1 | ?version=1.4.2 | ?index=1 | ?action=latest-release, or POST JSON',
      };
    }

    const versionDocPath = `docs/feedback/v${rawVersion}.md`;
    const docUrl = `https://github.com/${repo}/blob/main/${versionDocPath}`;
    try {
      const file = await getRepoFile(repo, versionDocPath, token);
      return { ok: true, exists: file.exists, version: rawVersion, markdown: file.content, docUrl };
    } catch (err) {
      res.status(502);
      return { ok: false, error: err instanceof Error ? err.message : '读取公开反馈失败' };
    }
  }

  if (method !== 'POST') {
    res.status(405);
    return { ok: false, error: 'Method Not Allowed' };
  }

  if (!token) {
    res.status(503);
    return { ok: false, error: '反馈中转服务未配置 GITHUB_FEEDBACK_TOKEN 环境变量' };
  }

  const forwarded = String(ctx.headers?.['x-forwarded-for'] || '');
  const sourceIp = forwarded.split(',')[0]?.trim() || String(ctx.headers?.['x-real-ip'] || 'unknown');
  if (!checkRateLimit(sourceIp)) {
    res.status(429);
    return { ok: false, error: '提交过于频繁，请几分钟后再试' };
  }

  const payload = (ctx.body || {}) as Record<string, unknown>;
  const rawVersion = String(payload.version ?? '').trim().replace(/^v/i, '');
  if (!VERSION_REGEX.test(rawVersion)) {
    res.status(400);
    return { ok: false, error: '版本号格式无效（需为 X.Y.Z）' };
  }

  const rawCategory = String(payload.category ?? '').trim();
  if (!(rawCategory in CATEGORY_LABELS)) {
    res.status(400);
    return { ok: false, error: '反馈分类无效' };
  }
  const categoryLabel = CATEGORY_LABELS[rawCategory];

  const rawContent = String(payload.content ?? '').trim();
  if (rawContent.length < 4 || rawContent.length > 1500) {
    res.status(400);
    return { ok: false, error: '反馈内容长度需在 4 到 1500 字之间' };
  }

  const contact = sanitizeInline(payload.contact, 100);
  const platform = sanitizeInline(payload.platform, 60) || '未知平台';
  const safeContent = sanitizeMarkdownBody(rawContent);
  const timestamp = formatBeijingTimestamp();

  const versionDocPath = `docs/feedback/v${rawVersion}.md`;
  const docUrl = `https://github.com/${repo}/blob/main/${versionDocPath}`;

  const entryBlock = [
    `### [${categoryLabel}] ${timestamp}`,
    '',
    `- **平台**：${platform}`,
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
      // Ignore transient README index update races
    }

    return { ok: true, version: rawVersion, docUrl, markdown: finalDocContent };
  } catch (err) {
    res.status(502);
    return { ok: false, error: err instanceof Error ? err.message : '写入公开反馈文档失败' };
  }
}
