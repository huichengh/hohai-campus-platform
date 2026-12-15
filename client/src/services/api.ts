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

/** 静默镜像写操作到 SQLite（离线自动忽略），自动附带当前合法用户身份 */
function currentIdentity(): { userId: string; userName: string } {
  try {
    const raw = localStorage.getItem('szz.db');
    if (!raw) return { userId: '', userName: '' };
    const db = JSON.parse(raw) as {
      session?: { role?: string; userId?: string };
      users?: { id: string; name: string }[];
    };
    const userId = db.session?.role === 'guest' ? '' : db.session?.userId ?? '';
    const userName = db.users?.find((u) => u.id === userId)?.name ?? '';
    return { userId, userName };
  } catch {
    return { userId: '', userName: '' };
  }
}

/** 静默镜像写操作到 SQLite（离线自动忽略） */
export function mirror(action: string, payload: unknown) {
  if (mode !== 'online') return;
  fetch(`/api/mirror/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ payload, ...currentIdentity(), at: new Date().toISOString() }),
  }).catch(() => undefined);
}

/** 在线状态监听：online / 页面重新可见时立即复探，并每 45 秒兜底复探 */
export function startHealthMonitor(intervalMs = 45000): () => void {
  const probe = () => {
    void probeHealth(1200);
  };
  const onOnline = () => probe();
  const onVisible = () => {
    if (document.visibilityState === 'visible') probe();
  };
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  const timer = window.setInterval(probe, intervalMs);
  return () => {
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    window.clearInterval(timer);
  };
}
