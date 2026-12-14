/**
 * 开发期统一调试输出。
 * 仅在 DEV 构建下通过 console.debug 输出到浏览器 F12 控制台；
 * 生产构建彻底静默，任何环境都不写入页面 DOM。
 */
export function devLog(scope: string, message: string, data?: unknown) {
  if (!import.meta.env.DEV) return;
  const tag = `[水之子/${scope}]`;
  if (data === undefined) {
    console.debug(tag, message);
  } else {
    console.debug(tag, message, data);
  }
}
