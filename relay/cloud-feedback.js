'use strict';

/**
 * 食刻 · CalSnap 用户反馈国内直连中转云函数（零第三方依赖）
 * ------------------------------------------------------------
 * 一份代码同时兼容：
 *   1. 阿里云函数计算 FC 3.0（推荐选择「中国香港 cn-hongkong」，Node.js 20，HTTP 触发器）
 *      -> 入口函数：index.handler
 *   2. 腾讯云云函数 SCF（推荐选择「中国香港 ap-hongkong」，Node.js 18/20，事件函数 + 函数 URL）
 *      -> 入口函数：index.main_handler
 *
 * 只需在云函数「环境变量」中配置：
 *   GITHUB_FEEDBACK_TOKEN = 你的 GitHub Fine-Grained PAT（仅勾选 calsnap-food-calorie-app 的 Contents: Read and write）
 * 可选环境变量：
 *   GITHUB_REPO = pluto10072/calsnap-food-calorie-app（默认即此仓库）
 *
 * 切勿将 GITHUB_FEEDBACK_TOKEN 写入客户端源码或公开仓库！
 */

const DEFAULT_REPO = 'pluto10072/calsnap-food-calorie-app';
const VERSION_REGEX = /^\d+\.\d+\.\d+$/;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const RATE_LIMIT_MAX_REQUESTS = 6;

const CATEGORY_LABELS = {
  recognition: '识别不准',
  bug: 'Bug 反馈',
  feature: '功能建议',
  food_db: '补充食物库',
  other: '其他',
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store',
};

// Best-effort in-memory per-IP burst limiter for warm cloud function instances
const ipSubmitBuckets = new Map();

function checkRateLimit(ip) {
  const key = (ip || 'unknown').trim() || 'unknown';
  const now = Date.now();
  const recent = (ipSubmitBuckets.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    ipSubmitBuckets.set(key, recent);
    return false;
  }
  recent.push(now);
  ipSubmitBuckets.set(key, recent);
  if (ipSubmitBuckets.size > 500) {
    for (const [k, list] of ipSubmitBuckets.entries()) {
      const kept = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
      if (kept.length === 0) ipSubmitBuckets.delete(k);
      else ipSubmitBuckets.set(k, kept);
    }
  }
  return true;
}

function makeResponse(statusCode, bodyObj) {
  return {
    isBase64Encoded: false,
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
    },
    body: bodyObj === null ? '' : JSON.stringify(bodyObj),
  };
}

function sanitizeInline(text, maxLen) {
  return String(text || '')
    .replace(/\r?\n+/g, ' ')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/```/g, "'''")
    .replace(/\|/g, '\\|')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMarkdownBody(text) {
  return String(text || '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'))
    .replace(/```/g, "'''")
    .split('\n')
    .map((line) => line.replace(/^(\s*)(#{1,6})(\s)/, '$1\\$2$3'))
    .join('\n')
    .trim();
}

function formatBeijingTimestamp(date = new Date()) {
  const bj = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bj.getUTCDate()).padStart(2, '0');
  const hh = String(bj.getUTCHours()).padStart(2, '0');
  const mm = String(bj.getUTCMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm} (UTC+8)`;
}

function compareSemverDesc(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pb[i] || 0) !== (pa[i] || 0)) return (pb[i] || 0) - (pa[i] || 0);
  }
  return 0;
}

function githubHeaders(token, extra = {}) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'CalSnap-Feedback-Relay',
    ...extra,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchWithRetry(url, options, retries = 2) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error('GitHub network request failed');
}

async function getRepoFile(repo, path, token) {
  const res = await fetchWithRetry(`https://api.github.com/repos/${repo}/contents/${path}`, {
    method: 'GET',
    headers: githubHeaders(token),
  });
  if (res.status === 404) {
    return { exists: false, content: '' };
  }
  if (!res.ok) {
    throw new Error(`GitHub read failed (${res.status}) for ${path}`);
  }
  const data = await res.json();
  const decoded = data.content
    ? Buffer.from(String(data.content).replace(/\s+/g, ''), 'base64').toString('utf8')
    : '';
  return {
    exists: true,
    sha: data.sha,
    content: decoded,
  };
}

async function putRepoFile(repo, path, content, message, token, sha) {
  const body = {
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
    const conflictErr = new Error('CONFLICT_409');
    conflictErr.code = 409;
    throw conflictErr;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GitHub commit failed (${res.status}): ${errText.slice(0, 160)}`);
  }
}

function buildVersionDocHeader(version) {
  return [
    `# 食刻 CalSnap v${version} 用户反馈记录`,
    '',
    `> 本文件记录 **v${version}** 版本的公开用户反馈，由食刻 CalSnap 应用内反馈自动按版本号归档。`,
    '',
    '---',
    '',
  ].join('\n');
}

function countFeedbackEntries(markdown) {
  const matches = String(markdown || '').match(/^###\s+/gm);
  return matches ? matches.length : 0;
}

function buildUpdatedReadme(existingReadme, version, entryCount) {
  const versionMap = new Map();
  const rowRegex = /^\|\s*`?v(\d+\.\d+\.\d+)`?\s*\|\s*(\d+)\s*\|/gm;
  let match;
  while ((match = rowRegex.exec(existingReadme || '')) !== null) {
    versionMap.set(match[1], parseInt(match[2], 10) || 0);
  }
  versionMap.set(version, entryCount);

  const sortedVersions = Array.from(versionMap.keys()).sort(compareSemverDesc);
  const rows = sortedVersions.map(
    (v) => `| v${v} | ${versionMap.get(v) || 0} | [查看 v${v} 反馈](./v${v}.md) |`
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

function parseIncomingEvent(rawEvent) {
  let ev = rawEvent;
  if (Buffer.isBuffer(ev)) {
    ev = JSON.parse(ev.toString('utf8'));
  } else if (typeof ev === 'string') {
    ev = JSON.parse(ev);
  }
  ev = ev || {};

  const method = String(
    ev.requestContext?.http?.method || ev.httpMethod || 'GET'
  ).toUpperCase();

  const query = {
    ...(ev.queryString || {}),
    ...(ev.queryStringParameters || {}),
    ...(ev.queryParameters || {}),
  };

  const headers = {};
  for (const [k, v] of Object.entries(ev.headers || {})) {
    headers[String(k).toLowerCase()] = String(v);
  }

  const sourceIp =
    headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    headers['x-real-ip'] ||
    ev.requestContext?.http?.sourceIp ||
    ev.requestContext?.sourceIp ||
    'unknown';

  let rawBody = ev.body || '';
  if (ev.isBase64Encoded && typeof rawBody === 'string') {
    rawBody = Buffer.from(rawBody, 'base64').toString('utf8');
  }

  return { method, query, headers, sourceIp, rawBody };
}

async function handleCoreRequest({ method, query, sourceIp, rawBody }) {
  const token = (process.env.GITHUB_FEEDBACK_TOKEN || '').trim();
  const repo = (process.env.GITHUB_REPO || DEFAULT_REPO).trim() || DEFAULT_REPO;

  if (method === 'OPTIONS') {
    return makeResponse(204, null);
  }

  if (method === 'GET') {
    if (query.ping === '1' || query.ping === 'true') {
      return makeResponse(200, {
        ok: true,
        service: 'calsnap-feedback-relay',
        repo,
        tokenConfigured: Boolean(token),
      });
    }

    if (query.action === 'latest-release') {
      try {
        const res = await fetchWithRetry(`https://api.github.com/repos/${repo}/releases/latest`, {
          method: 'GET',
          headers: githubHeaders(token),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return makeResponse(res.status, {
            ok: false,
            error: data.message || `获取最新版本失败（HTTP ${res.status}）`,
          });
        }
        return makeResponse(200, data);
      } catch (err) {
        return makeResponse(502, {
          ok: false,
          error: err instanceof Error ? err.message : '无法连接 GitHub Releases',
        });
      }
    }

    if (query.index === '1' || query.index === 'true') {
      const docUrl = `https://github.com/${repo}/blob/main/docs/feedback/README.md`;
      try {
        const file = await getRepoFile(repo, 'docs/feedback/README.md', token);
        return makeResponse(200, {
          ok: true,
          exists: file.exists,
          markdown: file.content,
          docUrl,
        });
      } catch (err) {
        return makeResponse(502, {
          ok: false,
          error: err instanceof Error ? err.message : '读取公开反馈目录失败',
        });
      }
    }

    const rawVersion = String(query.version || '').trim().replace(/^v/i, '');
    if (!VERSION_REGEX.test(rawVersion)) {
      return makeResponse(200, {
        ok: true,
        service: 'calsnap-feedback-relay',
        usage: 'GET ?ping=1 | ?version=1.4.2 | ?index=1 | ?action=latest-release, or POST JSON',
      });
    }

    const versionDocPath = `docs/feedback/v${rawVersion}.md`;
    const docUrl = `https://github.com/${repo}/blob/main/${versionDocPath}`;
    try {
      const file = await getRepoFile(repo, versionDocPath, token);
      return makeResponse(200, {
        ok: true,
        exists: file.exists,
        version: rawVersion,
        markdown: file.content,
        docUrl,
      });
    } catch (err) {
      return makeResponse(502, {
        ok: false,
        error: err instanceof Error ? err.message : '读取公开反馈失败',
      });
    }
  }

  if (method !== 'POST') {
    return makeResponse(405, { ok: false, error: 'Method Not Allowed' });
  }

  if (!token) {
    return makeResponse(503, { ok: false, error: '反馈中转服务未配置 GITHUB_FEEDBACK_TOKEN 环境变量' });
  }

  if (!checkRateLimit(sourceIp)) {
    return makeResponse(429, { ok: false, error: '提交过于频繁，请几分钟后再试' });
  }

  let payload;
  try {
    payload = typeof rawBody === 'object' && rawBody !== null ? rawBody : JSON.parse(rawBody || '{}');
  } catch {
    return makeResponse(400, { ok: false, error: '请求体必须为合法 JSON' });
  }

  const rawVersion = String(payload.version || '').trim().replace(/^v/i, '');
  if (!VERSION_REGEX.test(rawVersion)) {
    return makeResponse(400, { ok: false, error: '版本号格式无效（需为 X.Y.Z）' });
  }

  const rawCategory = String(payload.category || '').trim();
  if (!(rawCategory in CATEGORY_LABELS)) {
    return makeResponse(400, { ok: false, error: '反馈分类无效' });
  }
  const categoryLabel = CATEGORY_LABELS[rawCategory];

  const rawContent = String(payload.content || '').trim();
  if (rawContent.length < 4 || rawContent.length > 1500) {
    return makeResponse(400, { ok: false, error: '反馈内容长度需在 4 到 1500 字之间' });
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
        if (err && err.code === 409 && attempt < 2) {
          continue;
        }
        throw err;
      }
    }

    // Best-effort index update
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
      // Do not fail user feedback if README index update races
    }

    return makeResponse(200, {
      ok: true,
      version: rawVersion,
      docUrl,
      markdown: finalDocContent,
    });
  } catch (err) {
    return makeResponse(502, {
      ok: false,
      error: err instanceof Error ? err.message : '写入公开反馈文档失败',
    });
  }
}

// 阿里云函数计算 FC 3.0 HTTP 触发器入口
exports.handler = async (event) => {
  const req = parseIncomingEvent(event);
  return handleCoreRequest(req);
};

// 腾讯云云函数 SCF 事件函数 + 函数 URL 入口
exports.main_handler = async (event) => {
  const req = parseIncomingEvent(event);
  return handleCoreRequest(req);
};
