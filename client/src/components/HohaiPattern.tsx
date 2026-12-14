import { useMemo } from 'react';
import { cn } from '../shared/utils';

interface HohaiPatternProps {
  className?: string;
  color?: string;
  opacity?: number;
  size?: number;
}

/** 1924 梅花水纹暗纹：低透明度梅花瓣 + 水波，克制融入认证卡 / 通行码 / 荣誉卡 */
export function HohaiPattern({ className, color = '#004B97', opacity = 0.07, size = 46 }: HohaiPatternProps) {
  const id = useMemo(() => `hp${Math.random().toString(36).slice(2, 8)}`, []);
  return (
    <svg
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 h-full w-full', className)}
      style={{ opacity }}
    >
      <defs>
        <pattern id={id} width={size * 4} height={size * 4} patternUnits="userSpaceOnUse">
          <g fill="none" stroke={color} strokeWidth="1.1">
            <path d={`M0 ${size * 2.6} q ${size * 0.5} -${size * 0.45} ${size} 0 t ${size} 0 t ${size} 0 t ${size} 0`} />
            <path d={`M0 ${size * 3.4} q ${size * 0.5} -${size * 0.35} ${size} 0 t ${size} 0 t ${size} 0 t ${size} 0`} opacity=".6" />
            <g transform={`translate(${size * 1.1} ${size * 0.9})`}>
              {[0, 72, 144, 216, 288].map((deg) => (
                <path
                  key={deg}
                  d={`M0 0 c ${size * 0.16} -${size * 0.16} ${size * 0.3} -${size * 0.16} ${size * 0.38} 0 c -${size * 0.08} ${size * 0.16} -${size * 0.22} ${size * 0.16} -${size * 0.38} 0 z`}
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle r={size * 0.08} fill={color} stroke="none" />
            </g>
            <g transform={`translate(${size * 3.2} ${size * 2.1}) scale(.82)`}>
              {[0, 72, 144, 216, 288].map((deg) => (
                <path
                  key={deg}
                  d={`M0 0 c ${size * 0.16} -${size * 0.16} ${size * 0.3} -${size * 0.16} ${size * 0.38} 0 c -${size * 0.08} ${size * 0.16} -${size * 0.22} ${size * 0.16} -${size * 0.38} 0 z`}
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle r={size * 0.08} fill={color} stroke="none" />
            </g>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
