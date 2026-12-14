import { CheckCircle2, Info, XCircle } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { cn } from '../shared/utils';

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[86px] z-[1300] flex flex-col items-center gap-2 px-5">
      {toasts.map((t) => (
        <div
          key={t.id}
          onClick={() => dismissToast(t.id)}
          className={cn(
            'pointer-events-auto flex w-full max-w-[380px] animate-popIn items-start gap-2 rounded-xl px-3 py-2.5 text-[11.5px] leading-snug shadow-float backdrop-blur',
            t.tone === 'success'
              ? 'bg-[#0E9F6E]/95 text-white'
              : t.tone === 'error'
                ? 'bg-[#BE123C]/95 text-white'
                : 'bg-ink-900/90 text-white',
          )}
        >
          {t.tone === 'success' ? (
            <CheckCircle2 size={15} className="mt-[1px] shrink-0" />
          ) : t.tone === 'error' ? (
            <XCircle size={15} className="mt-[1px] shrink-0" />
          ) : (
            <Info size={15} className="mt-[1px] shrink-0" />
          )}
          <span className="flex-1">{t.message}</span>
        </div>
      ))}
    </div>
  );
}
