import type { CSSProperties, ReactNode } from 'react';
import { X, ChevronRight, ChevronLeft } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { cn } from '../shared/utils';
import { useScrollHeaderVisible } from '../hooks/useScrollHeaderVisible';

export function Card({
  children,
  className,
  style,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  return (
    <div
      className={cn('rounded-2xl border border-white/80 bg-white shadow-soft', onClick && 'cursor-pointer press', className)}
      style={style}
      onClick={onClick}
    >
      {children}
    </div>
  );
}

export function SectionHeader({
  title,
  subtitle,
  action,
  onAction,
  icon,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: string;
  onAction?: () => void;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-2.5 flex items-end justify-between px-1', className)}>
      <div className="flex items-center gap-1.5">
        {icon}
        <div>
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[11px] text-ink-400">{subtitle}</p>}
        </div>
      </div>
      {action && (
        <button onClick={onAction} className="flex items-center text-[11px] font-medium text-hohai-500">
          {action}
          <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
}

export function Tag({
  children,
  color,
  bg,
  className,
  dot,
}: {
  children: ReactNode;
  color?: string;
  bg?: string;
  className?: string;
  dot?: string;
}) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[10.5px] font-medium leading-none', className)}
      style={{ color: color ?? '#0A6CA8', background: bg ?? '#EAF3FB' }}
    >
      {dot && <i className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
      {children}
    </span>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  badge?: number | string;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
  size = 'md',
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto hide-scrollbar rounded-xl bg-hohai-100/70 p-1', className)}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            onClick={() => onChange(opt.value)}
            className={cn(
              'flex shrink-0 items-center justify-center gap-1 rounded-lg font-medium transition-all',
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'flex-1 px-3 py-1.5 text-[12.5px]',
              active ? 'bg-white text-hohai-700 shadow-sm' : 'text-ink-500',
            )}
          >
            {opt.label}
            {opt.badge !== undefined && (
              <span className={cn('rounded-full px-1 text-[9px]', active ? 'bg-hohai-100 text-hohai-700' : 'bg-white/70 text-ink-400')}>
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PrimaryButton({
  children,
  onClick,
  className,
  disabled,
  icon,
  variant = 'solid',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  disabled?: boolean;
  icon?: ReactNode;
  variant?: 'solid' | 'soft' | 'ghost' | 'gold';
  type?: 'button' | 'submit';
}) {
  const base = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-[13px] font-semibold transition active:scale-[0.98] disabled:opacity-45 disabled:active:scale-100';
  const styles =
    variant === 'solid'
      ? 'text-white hohai-gradient shadow-soft'
      : variant === 'soft'
        ? 'bg-hohai-50 text-hohai-700'
        : variant === 'gold'
          ? 'bg-gradient-to-r from-[#C8A24A] to-[#E0C579] text-white'
          : 'bg-white text-ink-600 border border-hohai-100';
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={cn(base, styles, className)}>
      {icon}
      {children}
    </button>
  );
}

export function GhostIconButton({
  children,
  onClick,
  className,
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  className?: string;
  label?: string;
}) {
  return (
    <button
      aria-label={label}
      onClick={onClick}
      className={cn('flex h-8 w-8 items-center justify-center rounded-full text-ink-500 transition active:scale-95', className)}
    >
      {children}
    </button>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  maxHeight = '82vh',
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  maxHeight?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center">
      <div className="absolute inset-0 animate-fadeIn bg-ink-900/45 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        className="relative z-10 flex w-full max-w-[420px] animate-slideUp flex-col overflow-hidden rounded-t-3xl bg-white"
        style={{ maxHeight }}
      >
        <div className="flex items-center justify-between border-b border-hohai-50 px-4 py-3">
          <div className="text-[15px] font-bold text-ink-900">{title}</div>
          <button onClick={onClose} className="rounded-full bg-hohai-50 p-1.5 text-ink-500 active:scale-95">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        {footer && <div className="border-t border-hohai-50 bg-white px-4 pb-5 pt-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Modal({
  open,
  onClose,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1150] flex items-center justify-center px-6">
      <div className="absolute inset-0 animate-fadeIn bg-ink-900/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className={cn('relative z-10 w-full max-w-[340px] animate-popIn overflow-hidden rounded-3xl bg-white', className)}
      >
        {children}
      </div>
    </div>
  );
}

export function BackHeader({
  title,
  subtitle,
  onBack,
  right,
  transparent,
}: {
  title: string;
  subtitle?: string;
  onBack: () => void;
  right?: ReactNode;
  transparent?: boolean;
}) {
  const { pathname } = useLocation();
  const { ref, visible } = useScrollHeaderVisible<HTMLDivElement>(pathname !== '/campus-map');

  return (
    <div
      ref={ref}
      className={cn(
        'sticky top-0 z-30 flex items-center gap-2 px-3 py-2.5 transition-transform duration-200 ease-out',
        visible ? 'translate-y-0' : '-translate-y-full pointer-events-none',
        transparent ? 'bg-transparent' : 'glass border-b border-white/60',
      )}
      style={{ paddingTop: 'calc(var(--app-safe-top) + 8px)' }}
    >
      <button onClick={onBack} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/80 text-ink-700 shadow-sm active:scale-95">
        <ChevronLeft size={18} />
      </button>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[15px] font-bold text-ink-900">{title}</div>
        {subtitle && <div className="truncate text-[10.5px] text-ink-400">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function EmptyState({ icon, title, desc }: { icon?: ReactNode; title: string; desc?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl bg-white/70 px-6 py-10 text-center">
      <div className="mb-2 text-hohai-300">{icon}</div>
      <div className="text-[13px] font-semibold text-ink-600">{title}</div>
      {desc && <div className="mt-1 text-[11px] text-ink-400">{desc}</div>}
    </div>
  );
}

export function ProgressBar({ value, color = '#004B97', className, height = 6 }: { value: number; color?: string; className?: string; height?: number }) {
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-hohai-100', className)} style={{ height }}>
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: color }} />
    </div>
  );
}

export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onClick,
  className,
}: {
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <div
      onClick={onClick}
      className={cn('flex items-center gap-3 px-3.5 py-3', onClick && 'cursor-pointer active:bg-hohai-50/60', className)}
    >
      {icon && <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-medium text-ink-800">{title}</div>
        {subtitle && <div className="mt-0.5 truncate text-[11px] text-ink-400">{subtitle}</div>}
      </div>
      {right ?? <ChevronRight size={15} className="text-ink-300" />}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <div className="mb-1 flex items-center justify-between">
        <span className="text-[11.5px] font-semibold text-ink-600">{label}</span>
        {hint && <span className="text-[10px] text-ink-400">{hint}</span>}
      </div>
      {children}
    </label>
  );
}

export const inputClass =
  'w-full rounded-xl border border-hohai-100 bg-hohai-50/60 px-3 py-2.5 text-[12.5px] text-ink-800 placeholder:text-ink-300 focus:border-hohai-300 focus:bg-white';
