import { logger } from './logger';

export type ConnectionMode = 'probing' | 'online' | 'offline';

let mode: ConnectionMode = 'probing';
const listeners = new Set<(m: ConnectionMode) => void>();

export function getConnectionMode(): ConnectionMode {
  return mode;
}

export function subscribeConnection(fn: (m: ConnectionMode) => void) {
  listeners.add(fn);
  fn(mode);
  return () => listeners.delete(fn);
}

function setMode(next: ConnectionMode) {
  if (mode === next) return;
  mode = next;
  listeners.forEach((fn) => fn(mode));
  logger.info('api', `后端连接状态：${next}`);
}

/** 800ms 超时探测 /api/health，不阻塞首屏；静态托管返回 index.html 时判定为离线 */
export async function probeHealth(timeout = 800): Promise<ConnectionMode> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    const res = await fetch('/api/health', { signal: ctrl.signal });
    const type = res.headers.get('content-type') ?? '';
    if (res.ok && type.includes('application/json')) {
      const data = (await res.json()) as { ok?: boolean };
      clearTimeout(timer);
      if (data?.ok) {
        setMode('online');
        return 'online';
      }
    }
    clearTimeout(timer);
    setMode('offline');
    return 'offline';
  } catch {
    setMode('offline');
    return 'offline';
  }
}

/** 静默镜像写操作到 SQLite（离线自动忽略） */
export function mirror(action: string, payload: unknown) {
  if (mode !== 'online') return;
  fetch(`/api/mirror/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, at: new Date().toISOString() }),
  }).catch(() => undefined);
}
