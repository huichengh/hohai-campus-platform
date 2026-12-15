import { useCallback, useEffect, useRef, useState } from 'react';
import { HAIBAO_SKINS } from '../shared/constants';
import { cn } from '../shared/utils';

const TIPS = [
  '我饮河海一滴水，我献祖国一生情',
  '点一下文化地标，就能点亮三校区印章哦',
  '图书馆余座和食堂拥挤度，我都盯着呢',
  '河海不择细流，故能就其深',
  '今天的浪花积分，记得花在喜欢的福利上',
];

interface Props {
  skin?: number;
  size?: number;
  className?: string;
  showSkinPicker?: boolean;
  onSkinChange?: (skin: number) => void;
  /** 点击播报的实况文案（如当前校区余座 / 单车 / 班次 / 印章进度） */
  lines?: string[];
  /** 外部事件联动的受控提示词（如点亮印章后的祝贺语） */
  externalTip?: string;
  /** 外部欢呼触发序号：每次变化触发一次扇翅轻跳 + 气泡 */
  celebrateKey?: number;
  /** 气泡对齐方式：右侧伴游向左延伸、左侧换装向右延伸，防出屏 */
  bubbleAlign?: 'left' | 'center' | 'right';
}

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 海宝白鹭：呼吸、眨眼、指针视线跟随、点击扇翅轻跳、4 套河海皮肤 */
export function Live2DHaiBao({
  skin = 0,
  size = 132,
  className,
  showSkinPicker,
  onSkinChange,
  lines,
  externalTip,
  celebrateKey,
  bubbleAlign = 'center',
}: Props) {
  const [internalSkin, setInternalSkin] = useState(skin);
  /* 受控场景以外部 skin 为准；未传 onSkinChange 时才使用内部状态 */
  const activeSkin = onSkinChange ? skin : internalSkin;
  const meta = HAIBAO_SKINS.find((s) => s.id === activeSkin) ?? HAIBAO_SKINS[0];
  const [tip, setTip] = useState('');
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [flap, setFlap] = useState(false);

  const faceRef = useRef<HTMLSpanElement | null>(null);
  const frameRef = useRef(0);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const tipTimer = useRef(0);
  const flapTimer = useRef(0);
  const lastCheer = useRef(0);

  useEffect(() => {
    if (!onSkinChange) setInternalSkin(skin);
  }, [skin, onSkinChange]);

  /* 指针视线追踪：window pointermove + rAF 节流，减少动态效果时停用 */
  useEffect(() => {
    if (reducedMotion()) return;
    const onMove = (event: PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY };
      if (frameRef.current) return;
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = 0;
        const el = faceRef.current;
        const point = pointerRef.current;
        if (!el || !point) return;
        const rect = el.getBoundingClientRect();
        const nx = Math.max(-1, Math.min(1, (point.x - (rect.left + rect.width / 2)) / (rect.width * 0.95)));
        const ny = Math.max(-1, Math.min(1, (point.y - (rect.top + rect.height * 0.4)) / (rect.height * 0.8)));
        setGaze((prev) =>
          Math.abs(prev.x - nx) < 0.03 && Math.abs(prev.y - ny) < 0.03
            ? prev
            : { x: Math.round(nx * 100) / 100, y: Math.round(ny * 100) / 100 },
        );
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
    };
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(tipTimer.current);
      window.clearTimeout(flapTimer.current);
    },
    [],
  );

  /** 扇翅 + 轻跳，并可选播报一条气泡 */
  const cheer = useCallback(
    (text?: string) => {
      setFlap(true);
      window.clearTimeout(flapTimer.current);
      flapTimer.current = window.setTimeout(() => setFlap(false), 460);
      const pool = lines && lines.length > 0 ? lines : TIPS;
      const next = text ?? pool[Math.floor(Math.random() * pool.length)];
      setTip(next);
      window.clearTimeout(tipTimer.current);
      tipTimer.current = window.setTimeout(() => setTip(''), 3600);
    },
    [lines],
  );

  /* 外部欢呼联动：序号变化即触发一次 */
  useEffect(() => {
    if (!celebrateKey || celebrateKey === lastCheer.current) return;
    lastCheer.current = celebrateKey;
    cheer(externalTip);
  }, [celebrateKey, externalTip, cheer]);

  const headTilt = (gaze.x * 7).toFixed(2);
  const headShiftX = (gaze.x * 1.8).toFixed(2);
  const headShiftY = (gaze.y * 1.2).toFixed(2);
  const pupilX = (gaze.x * 2.6).toFixed(2);
  const pupilY = (gaze.y * 2.2).toFixed(2);
  const bodyShiftX = (-gaze.x * 1.4).toFixed(2);

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div className="relative" style={{ width: size }}>
        {tip && (
          <div
            className={cn(
              'absolute z-10 animate-popIn rounded-xl bg-white/95 px-2.5 py-2 text-center text-[9.5px] leading-snug text-ink-600 shadow-float',
              bubbleAlign === 'right'
                ? 'bottom-full right-1 mb-1.5 w-[192px] max-w-[calc(100vw-28px)]'
                : bubbleAlign === 'left'
                  ? 'bottom-full left-0 mb-1.5 w-[184px]'
                  : '-top-11 left-1/2 w-[176px] -translate-x-1/2',
            )}
          >
            {tip}
            <span
              className={cn(
                'absolute -bottom-1 h-2 w-2 rotate-45 bg-white',
                bubbleAlign === 'right' ? 'right-9' : bubbleAlign === 'left' ? 'left-8' : 'left-1/2 -translate-x-1/2',
              )}
            />
          </div>
        )}
        <button
          type="button"
          onClick={() => cheer()}
          className="relative block animate-floaty active:scale-95"
          style={{ width: size, height: size }}
          aria-label="海宝"
        >
          <span ref={faceRef} className="block h-full w-full">
            <svg viewBox="0 0 200 200" width={size} height={size}>
              <ellipse cx="100" cy="180" rx="46" ry="7" fill="#0B1B2B" opacity="0.1" />
              <g className="animate-breathe" style={{ transformOrigin: '100px 140px' }}>
                <g className={cn(flap && 'hb-jump')} style={{ transformOrigin: '100px 150px' }}>
                  {/* 身体层：与头部反向微侧视差 */}
                  <g style={{ transform: `translate(${bodyShiftX}px, 0px)`, transition: 'transform 160ms ease-out' }}>
                    <path d="M70 108 C66 74 78 50 94 44 C88 58 88 70 92 80 Z" fill={meta.body} stroke={meta.accent} strokeOpacity="0.18" strokeWidth="2" />
                    <ellipse cx="98" cy="136" rx="52" ry="38" fill={meta.body} stroke={meta.accent} strokeOpacity="0.22" strokeWidth="2.2" />
                    <path d="M108 112 C142 112 162 128 158 148 C150 164 124 166 108 152 C98 143 98 122 108 112 Z" fill={meta.accent} opacity="0.14" />
                    <path d="M116 118 C138 122 148 134 146 146" stroke={meta.accent} strokeOpacity="0.35" strokeWidth="1.6" fill="none" />
                    <path d="M122 60 C120 82 118 98 112 112" stroke={meta.body} strokeWidth="20" strokeLinecap="round" />
                    <g className={cn(flap && 'hb-wing-l')}>
                      <path d="M62 118 C50 128 46 142 52 154" stroke={meta.body} strokeWidth="16" strokeLinecap="round" />
                      <path d="M60 124 C54 132 52 140 54 148" stroke={meta.accent} strokeOpacity="0.25" strokeWidth="1.6" fill="none" />
                    </g>
                    <g className={cn(flap && 'hb-wing-r')}>
                      <path d="M118 116 C126 112 134 112 142 116" stroke={meta.accent} strokeWidth="3" strokeLinecap="round" opacity="0.75" />
                      <circle cx="143" cy="116" r="2.6" fill={meta.beak} />
                    </g>
                    <path d="M84 166 L82 180 M80 180 L88 180 M114 166 L112 180 M110 180 L118 180" stroke={meta.beak} strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M84 84 C80 92 80 100 84 106" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                  </g>
                  {/* 头部层：随指针微倾（±7°） */}
                  <g
                    style={{
                      transform: `translate(${headShiftX}px, ${headShiftY}px) rotate(${headTilt}deg)`,
                      transformOrigin: '126px 74px',
                      transition: 'transform 180ms ease-out',
                    }}
                  >
                    <circle cx="126" cy="56" r="25" fill={meta.body} stroke={meta.accent} strokeOpacity="0.2" strokeWidth="2.2" />
                    <path d="M108 40 C104 30 108 24 116 22" stroke={meta.accent} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.55" />
                    <path d="M114 37 C114 26 120 20 128 19" stroke={meta.accent} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.45" />
                    <path d="M148 58 L170 64 L148 70 Z" fill={meta.beak} />
                    <path d="M148 64 L166 64" stroke="#B45309" strokeWidth="1.2" opacity="0.5" />
                    {/* 双瞳孔 + 高光：随指针偏移 ±2.6px */}
                    <g style={{ transform: `translate(${pupilX}px, ${pupilY}px)`, transition: 'transform 140ms ease-out' }}>
                      <g className="hb-eye">
                        <ellipse cx="135" cy="52" rx="3.4" ry="4.4" fill="#12304F" />
                        <circle cx="136" cy="50.5" r="1.1" fill="#fff" />
                      </g>
                      <g className="hb-eye hb-eye-delay">
                        <ellipse cx="121" cy="50" rx="3" ry="4" fill="#12304F" />
                        <circle cx="122" cy="48.7" r="0.9" fill="#fff" />
                      </g>
                    </g>
                    <circle
                      cx="130"
                      cy="62"
                      r="3.4"
                      fill="#F9A8B6"
                      style={{ opacity: flap ? 0.72 : 0.35, transition: 'opacity 300ms ease' }}
                    />
                    <path d="M126 66 C130 69 134 69 137 66" stroke="#B45309" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.45" />
                  </g>
                </g>
              </g>
            </svg>
          </span>
        </button>
      </div>

      {showSkinPicker && (
        <div className="relative z-10 mt-1 flex items-center gap-1.5 rounded-full bg-white/85 px-2 py-1 shadow-sm backdrop-blur">
          {HAIBAO_SKINS.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.name}
              onClick={() => {
                if (onSkinChange) onSkinChange(s.id);
                else setInternalSkin(s.id);
              }}
              className={cn(
                'h-4 w-4 rounded-full border-2 transition',
                activeSkin === s.id ? 'border-hohai-700 scale-110' : 'border-white',
              )}
              style={{ background: s.accent }}
            />
          ))}
          <span className="ml-0.5 text-[8px] text-ink-400">{HAIBAO_SKINS.find((s) => s.id === activeSkin)?.name}</span>
        </div>
      )}
    </div>
  );
}
