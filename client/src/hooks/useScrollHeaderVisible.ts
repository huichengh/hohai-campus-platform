import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * 二级页粘性顶栏「下滚隐藏 / 上滚显示」。
 * 优先绑定实际 overflow-y:auto 主滚动容器（data-scroll-container），否则回退 window。
 */
export function useScrollHeaderVisible<T extends HTMLElement>(enabled = true) {
  const ref = useRef<T | null>(null);
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    setVisible(true);
    if (!enabled) return;

    const el = ref.current;
    const scroller = (el?.closest('[data-scroll-container]') as HTMLElement | null) ?? null;
    const target: HTMLElement | Window = scroller ?? window;
    const readTop = () => (scroller ? scroller.scrollTop : window.scrollY);
    const readMax = () =>
      scroller
        ? Math.max(0, scroller.scrollHeight - scroller.clientHeight)
        : Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

    let last = readTop();
    let ticking = false;

    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        ticking = false;
        const top = readTop();
        const max = readMax();
        const delta = top - last;

        // 页面顶部：始终显示
        if (top <= 24) {
          setVisible(true);
          last = top;
          return;
        }
        // iOS 弹性回弹 / 触底回弹：忽略，不改变状态
        if (top < 0 || top >= max - 8) {
          last = top;
          return;
        }
        // 向下浏览（scrollTop 增大）超过阈值 → 隐藏
        if (delta > 8 && top > 56) setVisible(false);
        // 向上回滚（scrollTop 减小）→ 立即显示
        else if (delta < -8) setVisible(true);

        last = top;
      });
    };

    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [pathname, enabled]);

  return { ref, visible };
}
