import type { CampusId } from './types';

export function cn(...args: (string | false | null | undefined)[]): string {
  return args.filter(Boolean).join(' ');
}

export function uid(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function formatRelative(iso: string): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diff = Date.now() - t;
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} 小时前`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' });
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function isToday(iso: string): boolean {
  return new Date(iso).getTime() >= startOfToday();
}

/** 水之子成长段位 */
export const LEVELS = [
  { name: '一滴水', min: 0, color: '#7B8FA3', desc: '涓滴入海，故事刚刚开始' },
  { name: '清波浪花', min: 100, color: '#00A6D6', desc: '开始让校园因你更好' },
  { name: '奔涌细流', min: 300, color: '#0B84C0', desc: '众包之流，汇成江海' },
  { name: '扬子弄潮', min: 600, color: '#004B97', desc: '校园共创的中坚力量' },
  { name: '百川治水官', min: 1200, color: '#C8A24A', desc: '河海不择细流，故能就其深' },
] as const;

export function getLevel(points: number) {
  let idx = 0;
  LEVELS.forEach((lv, i) => {
    if (points >= lv.min) idx = i;
  });
  const current = LEVELS[idx];
  const next = LEVELS[idx + 1];
  const span = next ? next.min - current.min : 1;
  const progress = next ? clamp(Math.round(((points - current.min) / span) * 100), 0, 100) : 100;
  return { current, next, progress, index: idx };
}

/** 双档图片压缩：AI 识别 ≤800px，本地存储 ≤360px，防 QuotaExceededError */
export function compressImage(file: File, maxSize = 360, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 不可用'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export const CAMPUS_NAME: Record<CampusId, string> = {
  jiangning: '江宁校区',
  xikanglu: '西康路校区',
  changzhou: '常州校区',
};

export const CAMPUS_SHORT: Record<CampusId, string> = {
  jiangning: '江宁',
  xikanglu: '西康路',
  changzhou: '常州',
};
