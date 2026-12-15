import { useEffect, useRef, useState } from 'react';
import { pickRandomHohaiQuote } from '../shared/version';
import { cn } from '../shared/utils';

const SEEN_KEY = 'howave_splash_seen';

/** 本页面加载内的播放状态：StrictMode 重挂载时继续播放，不闪退、不重播两次 */
let startedThisLoad = false;
let finishedThisLoad = false;

function shouldPlay(): boolean {
  if (finishedThisLoad) return false;
  if (startedThisLoad) return true;
  startedThisLoad = true;
  try {
    if (sessionStorage.getItem(SEEN_KEY) === '1') {
      finishedThisLoad = true;
      return false;
    }
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* 隐私模式不可用 sessionStorage 时降级为模块级标记，同样只播一次 */
  }
  return true;
}

/** 品牌开机动画：手机壳内一次性播放，约 1.6s 后淡出卸载 */
export function BootSplash() {
  const [visible, setVisible] = useState(() => typeof window !== 'undefined' && shouldPlay());
  const [leaving, setLeaving] = useState(false);
  const [emblemOk, setEmblemOk] = useState(true);
  const [slogan] = useState(() => pickRandomHohaiQuote());
  const [reduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const timers = useRef<number[]>([]);

  const close = () => setLeaving(true);

  useEffect(() => {
    if (!visible) return;
    const hold = reduced ? 300 : 1600;
    const timer = window.setTimeout(() => setLeaving(true), hold);
    timers.current.push(timer);
    return () => window.clearTimeout(timer);
  }, [visible, reduced]);

  useEffect(() => {
    if (!visible || !leaving) return;
    const timer = window.setTimeout(() => {
      finishedThisLoad = true;
      setVisible(false);
    }, 300);
    timers.current.push(timer);
    return () => window.clearTimeout(timer);
  }, [visible, leaving]);

  useEffect(
    () => () => {
      timers.current.forEach((id) => window.clearTimeout(id));
      timers.current = [];
    },
    [],
  );

  if (!visible) return null;

  const motion = !reduced;

  return (
    <div
      role="status"
      aria-label="水之子 Howave 正在启动"
      onClick={close}
      className={cn(
        'absolute inset-0 z-[1150] flex select-none flex-col items-center justify-center overflow-hidden text-white',
        leaving && 'howave-splash-out',
      )}
      style={{
        paddingTop: 'var(--app-safe-top)',
        background: 'linear-gradient(160deg, #004B97 0%, #0E7CC9 100%)',
      }}
    >
      <button
        aria-label="跳过开机动画"
        onClick={(e) => {
          e.stopPropagation();
          close();
        }}
        className="absolute right-4 rounded-full bg-white/15 px-3 py-1 text-[11px] font-medium text-white/90 backdrop-blur"
        style={{ top: 'calc(var(--app-safe-top) + 8px)' }}
      >
        跳过
      </button>

      <div className="relative flex flex-col items-center">
        <div className="relative h-[72px] w-[72px]">
          {motion &&
            [0, 1].map((i) => (
              <span
                key={i}
                aria-hidden
                className="howave-ripple absolute inset-0 rounded-full border-2 border-white/60"
                style={{ animationDelay: `${i * 240}ms` }}
              />
            ))}
          {emblemOk && (
            <img
              src="./brand-emblem.jpg"
              alt=""
              aria-hidden
              onError={() => setEmblemOk(false)}
              className={cn(
                'h-[72px] w-[72px] rounded-full border-[3px] border-white object-cover',
                motion && 'howave-emblem-in',
              )}
            />
          )}
        </div>

        <div className={cn('mt-4 text-[28px] font-black leading-none', motion && 'howave-letter')}>水之子</div>
        <div className="mt-1.5 text-[11px] font-bold tracking-[0.34em] text-white/75">HOWAVE</div>
        <div
          className={cn('mt-2 text-[11px] text-white/80', motion && 'howave-fade-up')}
          style={motion ? { animationDelay: '600ms' } : undefined}
        >
          {slogan}
        </div>
      </div>

      {motion && (
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[86px] overflow-hidden">
          <svg
            className="howave-wave absolute bottom-0 left-0 h-[70px] w-[200%]"
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            style={{ animationDuration: '6s' }}
          >
            <path
              d="M0,64 C240,96 480,32 720,56 C960,80 1200,24 1440,56 L1440,120 L0,120 Z"
              fill="#ffffff"
              fillOpacity="0.1"
            />
          </svg>
          <svg
            className="howave-wave absolute bottom-0 left-0 h-[56px] w-[200%]"
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            style={{ animationDuration: '4s' }}
          >
            <path
              d="M0,72 C180,40 360,96 540,72 C720,48 900,96 1080,72 C1260,48 1350,84 1440,68 L1440,120 L0,120 Z"
              fill="#ffffff"
              fillOpacity="0.18"
            />
          </svg>
        </div>
      )}

      <div className="absolute bottom-6 left-0 right-0 text-center text-[10px] text-white/60">河海大学智慧校园</div>
    </div>
  );
}
