import { configure, handleChat, handleMock, handleVision } from './core.mjs';

const LIMIT = 20;
const WINDOW = 60_000;
const MAX_BODY = 5_000_000;
/** 正式线上站点：仅精确放行该域名，不再按 traesite.cn 泛域名通配 */
const OFFICIAL_ORIGINS = ['https://37pms3s6i2haf6i4foa.traesite.cn'];
const hits = new Map();

function rateHit(ip) {
  const now = Date.now();
  for (const [key, list] of hits) {
    const alive = list.filter((t) => now - t < WINDOW);
    if (alive.length) hits.set(key, alive);
    else hits.delete(key);
  }
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  list.push(now);
  hits.set(ip, list);
  return list.length <= LIMIT;
}

/** Origin 白名单：ALLOWED_ORIGINS + 正式域名 + 本地 localhost / 127.0.0.1 */
function isOriginAllowed(value, allowed) {
  if (!value) return false;
  if (allowed.includes(value) || OFFICIAL_ORIGINS.includes(value)) return true;
  try {
    const u = new URL(value);
    if (u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
  } catch {
    /* 非法 Origin 直接拒绝 */
  }
  return false;
}

/** Cloudflare Workers 入口：wrangler deploy 后绑定 AI_API_KEY 与 ALLOWED_ORIGINS */
export default {
  async fetch(request, env) {
    configure(env);
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const originOk = isOriginAllowed(origin, allowed);
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    if (originOk) headers['Access-Control-Allow-Origin'] = origin;

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (url.pathname === '/healthz') {
      return new Response(JSON.stringify({ ok: true, configured: Boolean(env.AI_API_KEY) }), { headers });
    }
    if (!url.pathname.startsWith('/api/ai/')) {
      return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
    }
    /* AI 接口强制来源校验：缺失 Origin 或不在白名单一律 403，杜绝跨站盗用额度 */
    if (!originOk) {
      return new Response(JSON.stringify({ error: 'forbidden origin' }), { status: 403, headers });
    }
    const ip = request.headers.get('cf-connecting-ip') || 'unknown';
    if (!rateHit(ip)) {
      return new Response(JSON.stringify({ error: 'too many requests' }), { status: 429, headers });
    }
    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
    }
    if (Number(request.headers.get('content-length') || 0) > MAX_BODY) {
      return new Response(JSON.stringify({ error: 'body too large' }), { status: 413, headers });
    }
    const raw = await request.text().catch(() => '');
    if (raw.length > MAX_BODY) {
      return new Response(JSON.stringify({ error: 'body too large' }), { status: 413, headers });
    }
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      return new Response(JSON.stringify({ error: 'invalid json' }), { status: 400, headers });
    }
    const action = url.pathname.slice('/api/ai/'.length);
    try {
      const out =
        action === 'chat'
          ? await handleChat(String(body.prompt || ''), body.system, body.history, request.signal)
          : action === 'vision'
            ? await handleVision(String(body.prompt || ''), String(body.image || ''), request.signal)
            : action === 'mock-interview'
              ? await handleMock(body.action, body, request.signal)
              : null;
      if (!out) return new Response(JSON.stringify({ error: 'unknown action' }), { status: 404, headers });
      return new Response(JSON.stringify(out), { headers });
    } catch (err) {
      const code = err && typeof err === 'object' ? err.code : '';
      /* 客户端已断开：不再回写响应体 */
      if (code === 'ABORTED') return new Response(null, { status: 499, headers });
      /* 参数越界统一 400，请求体超限 413，其余才归为网关 502 */
      if (err && typeof err === 'object' && err.status === 400) {
        return new Response(JSON.stringify({ error: String(err.message || err) }), { status: 400, headers });
      }
      return new Response(JSON.stringify({ error: String(err?.message || err) }), { status: 502, headers });
    }
  },
};
