/**
 * 前端诊断日志：仅开发环境在 F12 控制台输出，生产构建彻底静默。
 * 不写入页面 DOM，不在界面渲染任何日志内容。
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/** 开发期统一调试输出：仅在 DEV 构建下 console.debug，生产构建彻底静默 */
function devLog(scope: string, message: string, data?: unknown) {
  if (!import.meta.env.DEV) return;
  const tag = `[Howave/${scope}]`;
  if (data === undefined) {
    console.debug(tag, message);
  } else {
    console.debug(tag, message, data);
  }
}

export function log(level: LogLevel, scope: string, message: string, data?: unknown) {
  devLog(scope, `[${level}] ${message}`, data);
}

export const logger = {
  debug: (scope: string, message: string, data?: unknown) => log('debug', scope, message, data),
  info: (scope: string, message: string, data?: unknown) => log('info', scope, message, data),
  warn: (scope: string, message: string, data?: unknown) => log('warn', scope, message, data),
  error: (scope: string, message: string, data?: unknown) => log('error', scope, message, data),
};

export function installGlobalErrorLogging() {
  window.addEventListener('error', (e) => {
    logger.error('runtime', e.message || 'unknown error', { file: e.filename, line: e.lineno });
  });
  window.addEventListener('unhandledrejection', (e) => {
    logger.error('promise', 'unhandled rejection', { reason: String(e.reason) });
  });
  logger.info('app', '水之子（Howave）前端启动');
}
