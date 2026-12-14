/**
 * 前端诊断日志：仅开发环境在 F12 控制台输出，生产构建彻底静默。
 * 不写入页面 DOM，不在界面渲染任何日志内容。
 */

import { devLog } from '../shared/devLog';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogEntry {
  id: string;
  ts: string;
  level: LogLevel;
  scope: string;
  message: string;
  data?: unknown;
}

const DEV = import.meta.env.DEV;
const MAX_LOGS = 300;
const listeners = new Set<(logs: LogEntry[]) => void>();

let memoryLogs: LogEntry[] = [];

export function log(level: LogLevel, scope: string, message: string, data?: unknown) {
  if (DEV) {
    memoryLogs = [
      ...memoryLogs.slice(-(MAX_LOGS - 1)),
      {
        id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ts: new Date().toISOString(),
        level,
        scope,
        message,
        data,
      },
    ];
    listeners.forEach((fn) => fn([...memoryLogs]));
  }
  devLog(scope, message, data);
}

export const logger = {
  debug: (scope: string, message: string, data?: unknown) => log('debug', scope, message, data),
  info: (scope: string, message: string, data?: unknown) => log('info', scope, message, data),
  warn: (scope: string, message: string, data?: unknown) => log('warn', scope, message, data),
  error: (scope: string, message: string, data?: unknown) => log('error', scope, message, data),
  getLogs: (): LogEntry[] => (DEV ? [...memoryLogs] : []),
  subscribe(fn: (logs: LogEntry[]) => void) {
    if (!DEV) {
      fn([]);
      return () => undefined;
    }
    listeners.add(fn);
    fn([...memoryLogs]);
    return () => listeners.delete(fn);
  },
  clear() {
    if (!DEV) return;
    memoryLogs = [];
    listeners.forEach((fn) => fn([]));
  },
  exportText(): string {
    if (!DEV) return '';
    return memoryLogs
      .map((l) => `${l.ts} [${l.level.toUpperCase()}] (${l.scope}) ${l.message}`)
      .join('\n');
  },
};

export function installGlobalErrorLogging() {
  window.addEventListener('error', (e) => {
    logger.error('runtime', e.message || 'unknown error', { file: e.filename, line: e.lineno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    logger.error('promise', 'unhandled rejection', { reason: String(e.reason) });
  });
  logger.info('app', '水之子前端启动');
}
