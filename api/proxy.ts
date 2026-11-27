/**
 * Optional Zero-Dependency Edge CORS Proxy for 食刻 · CalSnap
 *
 * Works out-of-the-box when deployed on Vercel (`/api/proxy`) or Cloudflare Pages Functions.
 * Only needed if you use a custom OpenAI-compatible provider that blocks browser CORS requests.
 *
 * Security:
 * - Strictly allowlists known AI model API hosts (plus optional ALLOWED_PROXY_HOSTS env var).
 * - Blocks private/loopback IP ranges to prevent SSRF abuse.
 * - Never logs or stores user API keys.
 */

export const config = {
  runtime: 'edge',
};

const DEFAULT_ALLOWED_HOSTS = new Set<string>([
  'generativelanguage.googleapis.com',
  'open.bigmodel.cn',
  'dashscope.aliyuncs.com',
  'api.openai.com',
  'api.siliconflow.cn',
  'openrouter.ai',
  'api.deepseek.com',
  'api.moonshot.cn',
  'ark.cn-beijing.volces.com',
  'api.groq.com',
  'api.together.xyz',
]);

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

interface ProxyRequestPayload {
  targetUrl?: unknown;
  method?: unknown;
  headers?: unknown;
  body?: unknown;
}

function getExtraAllowedHosts(): string[] {
  const globalObj = globalThis as {
    process?: { env?: Record<string, string | undefined> };
  };
  const envVal = globalObj.process?.env?.ALLOWED_PROXY_HOSTS;
  if (!envVal) return [];
  return envVal
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
}

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Block RFC1918 & link-local IPv4 literals
  if (/^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lower)) {
    return true;
  }

  return false;
}

function isHostAllowed(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (isPrivateOrBlockedHost(lower)) return false;
  if (DEFAULT_ALLOWED_HOSTS.has(lower)) return true;

  const extra = getExtraAllowedHosts();
  return extra.includes(lower);
}

function jsonResponse(data: unknown, status: number): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: '仅支持 POST 请求' }, 405);
  }

  let payload: ProxyRequestPayload;
  try {
    payload = (await req.json()) as ProxyRequestPayload;
  } catch {
    return jsonResponse({ error: '请求体必须是合法 JSON' }, 400);
  }

  if (typeof payload.targetUrl !== 'string' || !payload.targetUrl.trim()) {
    return jsonResponse({ error: '缺少 targetUrl 参数' }, 400);
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(payload.targetUrl);
  } catch {
    return jsonResponse({ error: 'targetUrl 不是合法的 URL' }, 400);
  }

  if (parsedUrl.protocol !== 'https:') {
    return jsonResponse({ error: '代理仅允许转发 HTTPS 目标地址' }, 400);
  }

  if (!isHostAllowed(parsedUrl.hostname)) {
    return jsonResponse(
      {
        error: `目标域名 ${parsedUrl.hostname} 不在代理白名单中。如需支持自定义中转域名，请在部署环境变量中设置 ALLOWED_PROXY_HOSTS。`,
      },
      403
    );
  }

  const forwardHeaders = new Headers();
  forwardHeaders.set('Content-Type', 'application/json');

  if (payload.headers && typeof payload.headers === 'object' && !Array.isArray(payload.headers)) {
    for (const [k, v] of Object.entries(payload.headers as Record<string, unknown>)) {
      const lowerKey = k.toLowerCase();
      if (
        typeof v === 'string' &&
        (lowerKey === 'authorization' ||
          lowerKey === 'x-goog-api-key' ||
          lowerKey === 'http-referer' ||
          lowerKey === 'x-title')
      ) {
        forwardHeaders.set(k, v);
      }
    }
  }

  try {
    const upstream = await fetch(parsedUrl.toString(), {
      method: payload.method === 'GET' ? 'GET' : 'POST',
      headers: forwardHeaders,
      body:
        payload.method === 'GET'
          ? undefined
          : typeof payload.body === 'string'
            ? payload.body
            : JSON.stringify(payload.body ?? {}),
    });

    const responseText = await upstream.text();
    const contentType = upstream.headers.get('content-type') || 'application/json; charset=utf-8';

    return new Response(responseText, {
      status: upstream.status,
      headers: {
        ...CORS_HEADERS,
        'Content-Type': contentType,
      },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : '上游模型服务请求失败';
    return jsonResponse({ error: `代理转发失败：${msg}` }, 502);
  }
}
