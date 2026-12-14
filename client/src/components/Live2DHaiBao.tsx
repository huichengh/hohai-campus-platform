import { useEffect, useState } from 'react';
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
}

/** Live2D 风格白鹭「海宝」：呼吸、眨眼、点击对话、4 套河海皮肤 */
export function Live2DHaiBao({ skin = 0, size = 132, className, showSkinPicker, onSkinChange, lines }: Props) {
  const meta = HAIBAO_SKINS.find((s) => s.id === skin) ?? HAIBAO_SKINS[0];
  const [tip, setTip] = useState('');
  const [internalSkin, setInternalSkin] = useState(skin);

  useEffect(() => {
    setInternalSkin(skin);
  }, [skin]);

  const poke = () => {
    const pool = lines && lines.length > 0 ? lines : TIPS;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setTip(next);
    window.setTimeout(() => setTip(''), 3600);
  };

  return (
    <div className={cn('flex flex-col items-center', className)}>
      <div className="relative" style={{ width: size }}>
        {tip && (
          <div className="absolute -top-11 left-1/2 z-10 w-[168px] -translate-x-1/2 animate-popIn rounded-xl bg-white/95 px-2.5 py-2 text-center text-[9.5px] leading-snug text-ink-600 shadow-float">
            {tip}
            <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-white" />
          </div>
        )}
        <button
          onClick={poke}
          className="relative block animate-floaty active:scale-95"
          style={{ width: size, height: size }}
          aria-label="海宝"
        >
          <svg viewBox="0 0 200 200" width={size} height={size}>
            <ellipse cx="100" cy="180" rx="46" ry="7" fill="#0B1B2B" opacity="0.1" />
            <g className="animate-breathe" style={{ transformOrigin: '100px 140px' }}>
              <path d="M70 108 C66 74 78 50 94 44 C88 58 88 70 92 80 Z" fill={meta.body} stroke={meta.accent} strokeOpacity="0.18" strokeWidth="2" />
              <ellipse cx="98" cy="136" rx="52" ry="38" fill={meta.body} stroke={meta.accent} strokeOpacity="0.22" strokeWidth="2.2" />
              <path d="M108 112 C142 112 162 128 158 148 C150 164 124 166 108 152 C98 143 98 122 108 112 Z" fill={meta.accent} opacity="0.14" />
              <path d="M116 118 C138 122 148 134 146 146" stroke={meta.accent} strokeOpacity="0.35" strokeWidth="1.6" fill="none" />
              <path d="M122 60 C120 82 118 98 112 112" stroke={meta.body} strokeWidth="20" strokeLinecap="round" />
              <circle cx="126" cy="56" r="25" fill={meta.body} stroke={meta.accent} strokeOpacity="0.2" strokeWidth="2.2" />
              <path d="M108 40 C104 30 108 24 116 22" stroke={meta.accent} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.55" />
              <path d="M114 37 C114 26 120 20 128 19" stroke={meta.accent} strokeWidth="2.2" strokeLinecap="round" fill="none" opacity="0.45" />
              <path d="M148 58 L170 64 L148 70 Z" fill={meta.beak} />
              <path d="M148 64 L166 64" stroke="#B45309" strokeWidth="1.2" opacity="0.5" />
              <ellipse className="hb-eye" cx="135" cy="52" rx="3.4" ry="4.4" fill="#12304F" />
              <ellipse className="hb-eye hb-eye-delay" cx="121" cy="50" rx="3" ry="4" fill="#12304F" />
              <circle cx="136" cy="50.5" r="1.1" fill="#fff" />
              <circle cx="122" cy="48.7" r="0.9" fill="#fff" />
              <circle cx="130" cy="62" r="3.4" fill="#F9A8B6" opacity="0.35" />
              <path d="M126 66 C130 69 134 69 137 66" stroke="#B45309" strokeWidth="1.2" strokeLinecap="round" fill="none" opacity="0.45" />
              <path d="M84 166 L82 180 M80 180 L88 180 M114 166 L112 180 M110 180 L118 180" stroke={meta.beak} strokeWidth="3.2" strokeLinecap="round" />
              <path d="M62 118 C50 128 46 142 52 154" stroke={meta.body} strokeWidth="16" strokeLinecap="round" />
              <path d="M60 124 C54 132 52 140 54 148" stroke={meta.accent} strokeOpacity="0.25" strokeWidth="1.6" fill="none" />
              <path d="M118 116 C126 112 134 112 142 116" stroke={meta.accent} strokeWidth="3" strokeLinecap="round" opacity="0.75" />
              <circle cx="143" cy="116" r="2.6" fill={meta.beak} />
              <path d="M84 84 C80 92 80 100 84 106" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            </g>
          </svg>
        </button>
      </div>

      {showSkinPicker && (
        <div className="mt-1 flex items-center gap-1.5 rounded-full bg-white/85 px-2 py-1 shadow-sm backdrop-blur">
          {HAIBAO_SKINS.map((s) => (
            <button
              key={s.id}
              title={s.name}
              onClick={() => {
                setInternalSkin(s.id);
                onSkinChange?.(s.id);
              }}
              className={cn(
                'h-4 w-4 rounded-full border-2 transition',
                internalSkin === s.id ? 'border-hohai-700 scale-110' : 'border-white',
              )}
              style={{ background: s.accent }}
            />
          ))}
          <span className="ml-0.5 text-[8px] text-ink-400">{HAIBAO_SKINS.find((s) => s.id === internalSkin)?.name}</span>
        </div>
      )}
    </div>
  );
}
