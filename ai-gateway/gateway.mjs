/**
 * 河海 Howave 无密 AI 网关（Node 20，零依赖）
 * 路由：POST /api/ai/chat、/api/ai/vision、/api/ai/mock-interview；GET /healthz
 * 密钥仅从服务端环境变量 AI_API_KEY 读取，CORS 白名单由 ALLOWED_ORIGINS 控制。
 */

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { apiKey, configure, handleChat, handleMock, handleVision } from './core.mjs';

/** 原生读取同目录 .env：本地 node gateway.mjs 也能拿到密钥，不引入第三方依赖 */
function loadEnvFile() {
  try {
    const text = readFileSync(new URL('./.env', import.meta.url), 'utf8');
    text.split(/\r?\n/).forEach((line) => {
      const matched = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!matched) return;
      const key = matched[1];
      const value = matched[2].trim().replace(/^["']|["']$/g, '');
      if (!(key in process.env)) process.env[key] = value;
    });
  } catch {
    /* 无 .env 时继续使用平台环境变量 */
  }
}

loadEnvFile();
configure(process.env);

const PORT = Number(process.env.PORT || 8000);
const ALLOWED = (process.env.ALLOWED_ORIGINS || 'https://37pms3s6i2haf6i4foa.traesite.cn,http://localhost:5190,http://localhost:4196,http://localhost:4197')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
/** 正式线上站点：仅精确放行该域名，不再按 traesite.cn 泛域名通配 */
const OFFICIAL_ORIGINS = ['https://37pms3s6i2haf6i4foa.traesite.cn'];
const TRUST_PROXY = process.env.TRUST_PROXY === '1';
const LIMIT = 20;
const WINDOW = 60_000;
const hits = new Map();

function originAllowed(origin) {
  if (!origin) return false;
  if (ALLOWED.includes(origin) || OFFICIAL_ORIGINS.includes(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return true;
  } catch {
    /* 非法 Origin 直接拒绝 */
  }
  return false;
}

function corsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && originAllowed(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

function send(res, status, data, origin) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...corsHeaders(origin) });
  res.end(JSON.stringify(data));
}

/** 默认取 socket 地址；仅显式信任代理时取 X-Forwarded-For 末尾 IP */
function clientIp(req) {
  if (TRUST_PROXY) {
    const chain = String(req.headers['x-forwarded-for'] || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (chain.length) return chain[chain.length - 1];
  }
  return req.socket.remoteAddress || 'unknown';
}

/** 顺带清理过期滑窗记录，避免 hits Map 无限增长 */
function pruneHits(now) {
  for (const [ip, list] of hits) {
    const alive = list.filter((t) => now - t < WINDOW);
    if (alive.length) hits.set(ip, alive);
    else hits.delete(ip);
  }
}

function rateHit(ip) {
  const now = Date.now();
  pruneHits(now);
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  list.push(now);
  hits.set(ip, list);
  return list.length <= LIMIT;
}

function readBody(req, limit = 5_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('body too large'), { code: 'BODY_TOO_LARGE' }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {});
      } catch {
        reject(Object.assign(new Error('invalid json'), { code: 'INVALID_JSON' }));
      }
    });
    req.on('error', reject);
  });
}

export async function handleRequest(req, res) {
  const origin = req.headers.origin;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, corsHeaders(origin));
    res.end();
    return;
  }
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/healthz') {
    send(res, 200, { ok: true, configured: Boolean(apiKey()) }, origin);
    return;
  }
  if (!url.pathname.startsWith('/api/ai/')) {
    send(res, 404, { error: 'not found' }, origin);
    return;
  }
  /* AI 接口强制来源校验：缺失 Origin 或不在白名单一律 403，杜绝跨站盗用额度 */
  if (!originAllowed(origin)) {
    send(res, 403, { error: 'forbidden origin' }, origin);
    return;
  }
  const ip = clientIp(req);
  if (!rateHit(ip)) {
    send(res, 429, { error: 'too many requests' }, origin);
    return;
  }
  if (req.method !== 'POST') {
    send(res, 405, { error: 'method not allowed' }, origin);
    return;
  }
  const controller = new AbortController();
  const onClose = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on('close', onClose);
  try {
    const body = await readBody(req);
    const action = url.pathname.slice('/api/ai/'.length);
    if (action === 'chat') {
      send(res, 200, await handleChat(String(body.prompt || ''), body.system, body.history, controller.signal), origin);
      return;
    }
    if (action === 'vision') {
      send(res, 200, await handleVision(String(body.prompt || ''), String(body.image || ''), controller.signal), origin);
      return;
    }
    if (action === 'mock-interview') {
      send(res, 200, await handleMock(body.action, body, controller.signal), origin);
      return;
    }
    send(res, 404, { error: 'unknown action' }, origin);
  } catch (err) {
    const code = err && typeof err === 'object' ? err.code : '';
    if (code === 'ABORTED') return;
    if (code === 'QUEUE_FULL') {
      send(res, 503, { error: 'AI busy, please retry later', code: 'QUEUE_FULL' }, origin);
      return;
    }
    /* 请求体超限 413、JSON 或参数非法 400，其余才归为上游 502 */
    if (code === 'BODY_TOO_LARGE') {
      send(res, 413, { error: 'body too large' }, origin);
      return;
    }
    if (code === 'INVALID_JSON' || (err && typeof err === 'object' && err.status === 400)) {
      send(res, 400, { error: err instanceof Error ? err.message : 'invalid request' }, origin);
      return;
    }
    send(res, 502, { error: err instanceof Error ? err.message : 'AI failed' }, origin);
  } finally {
    res.off('close', onClose);
  }
}

const isMain = process.argv[1] && /gateway\.mjs$/.test(process.argv[1].replace(/\\/g, '/'));
if (isMain) {
  createServer(handleRequest).listen(PORT, '0.0.0.0', () => {
    console.log(`[Howave AI Gateway] listening on ${PORT}`);
  });
}
