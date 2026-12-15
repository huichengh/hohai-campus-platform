import fs from 'node:fs';
import path from 'node:path';

const LOG_DIR = path.resolve(process.cwd(), 'logs');
const LOG_FILE = path.join(LOG_DIR, 'app.log');
const MAX_SIZE = 5 * 1024 * 1024;

function ensureDir() {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  } catch {
    /* ignore */
  }
}

function rotate() {
  try {
    if (fs.existsSync(LOG_FILE) && fs.statSync(LOG_FILE).size > MAX_SIZE) {
      fs.renameSync(LOG_FILE, path.join(LOG_DIR, 'app.log.1'));
    }
  } catch {
    /* ignore */
  }
}

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export function log(level: LogLevel, scope: string, message: string, data?: unknown) {
  ensureDir();
  rotate();
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    data: data === undefined ? undefined : serialize(data),
  });
  try {
    fs.appendFileSync(LOG_FILE, `${line}\n`, 'utf8');
  } catch {
    /* ignore */
  }
  const tag = `[Howave/${scope}]`;
  if (level === 'error') console.error(tag, message, data ?? '');
  else if (level === 'warn') console.warn(tag, message, data ?? '');
  else console.log(tag, message);
}

function serialize(data: unknown) {
  try {
    const s = JSON.stringify(data);
    if (s && s.length > 4000) return `${s.slice(0, 4000)}…`;
    return JSON.parse(s);
  } catch {
    return String(data);
  }
}

export function logDir(): string {
  return LOG_DIR;
}

export function requestLogger() {
  return (req: { method: string; originalUrl: string }, res: { statusCode: number; on: (evt: string, fn: () => void) => void }, next: () => void) => {
    const started = Date.now();
    res.on('finish', () => {
      const ms = Date.now() - started;
      const level: LogLevel = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      if (!req.originalUrl.includes('/api/health')) {
        log(level, 'http', `${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
      }
    });
    next();
  };
}
