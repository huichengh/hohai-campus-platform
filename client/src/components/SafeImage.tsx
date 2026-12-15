import { useEffect, useMemo, useState } from 'react';
import { cn } from '../shared/utils';

export type ImageKind = 'food' | 'item' | 'campus' | 'book' | 'avatar' | 'shop' | 'club';

const PALETTE: Record<ImageKind, [string, string, string]> = {
  food: ['#FFF4E8', '#FFD9A8', '#B45309'],
  item: ['#EAF3FB', '#BFDDF5', '#0A6CA8'],
  campus: ['#E8F6FB', '#B9E4F3', '#004B97'],
  book: ['#EEF2FF', '#C7D2FE', '#3730A3'],
  avatar: ['#004B97', '#00A6D6', '#FFFFFF'],
  shop: ['#FDF2F8', '#FBCFE8', '#9D174D'],
  club: ['#F5F3FF', '#DDD6FE', '#5B21B6'],
};

function fallbackSvg(kind: ImageKind, label: string): string {
  const [bg, mid, ink] = PALETTE[kind];
  const text = label.slice(0, 6);
  const glyph =
    kind === 'food'
      ? `<circle cx="100" cy="88" r="34" fill="${mid}"/><circle cx="100" cy="88" r="22" fill="#fff" opacity=".75"/><path d="M56 60v56M148 60v56" stroke="${ink}" stroke-width="5" stroke-linecap="round" opacity=".45"/>`
      : kind === 'book'
        ? `<rect x="62" y="58" width="76" height="62" rx="6" fill="#fff" opacity=".9"/><path d="M76 76h48M76 90h48M76 104h30" stroke="${ink}" stroke-width="4" stroke-linecap="round" opacity=".5"/>`
        : kind === 'campus'
          ? `<path d="M40 112c14-10 26-10 40 0s26 10 40 0 26-10 40 0v18c-14-8-26-8-40 0s-26 8-40 0-26-8-40 0z" fill="${mid}"/><circle cx="100" cy="72" r="16" fill="#fff" opacity=".85"/>`
          : kind === 'avatar'
            ? `<circle cx="100" cy="78" r="22" fill="#fff" opacity=".95"/><path d="M60 142c8-26 24-38 40-38s32 12 40 38z" fill="#fff" opacity=".9"/>`
            : `<rect x="66" y="64" width="68" height="56" rx="8" fill="#fff" opacity=".9"/><path d="M80 92h40M80 104h26" stroke="${ink}" stroke-width="4" stroke-linecap="round" opacity=".45"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="160" viewBox="0 0 200 160">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
    <rect width="200" height="160" fill="url(#g)"/>
    <g opacity=".16" stroke="${ink}" stroke-width="2"><path d="M-10 20L60 60M170 10L210 34M-10 130L50 100M150 150L215 120"/></g>
    ${glyph}
    <text x="100" y="150" text-anchor="middle" font-size="11" fill="${ink}" font-family="PingFang SC, Microsoft YaHei, sans-serif" opacity=".8">${text}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface SafeImageProps {
  src?: string;
  alt: string;
  kind?: ImageKind;
  className?: string;
  imgClassName?: string;
  rounded?: string;
}

/** 全站统一图片组件：加载失败或空地址时降级为河海风 SVG，杜绝裂图 */
export function SafeImage({ src, alt, kind = 'food', className, imgClassName, rounded }: SafeImageProps) {
  const fallback = useMemo(() => fallbackSvg(kind, alt || '水之子 Howave'), [kind, alt]);
  const [current, setCurrent] = useState(src || fallback);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setCurrent(src || fallback);
    setLoaded(false);
  }, [src, fallback]);

  return (
    <div
      className={cn('relative overflow-hidden bg-hohai-50', rounded ?? 'rounded-xl', className)}
    >
      {!loaded && <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-hohai-100 to-hohai-50" />}
      <img
        src={current}
        alt={alt}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => {
          setCurrent(fallback);
          setLoaded(true);
        }}
        className={cn('h-full w-full object-cover transition-opacity duration-300', loaded ? 'opacity-100' : 'opacity-0', imgClassName)}
      />
    </div>
  );
}

export { fallbackSvg };
