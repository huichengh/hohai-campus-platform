import type { TimetableSlot } from '../shared/types';
import { SLOT_TIMES, WEEKDAYS } from '../shared/constants';
import { cn } from '../shared/utils';

const ROW = 44;

const TYPE_STYLE: Record<TimetableSlot['slotType'], { bg: string; border: string; text: string; label: string }> = {
  course: { bg: '#EAF3FB', border: '#BBDDF2', text: '#004B97', label: '课程' },
  career_talk: { bg: '#FFF7E6', border: '#F3D19B', text: '#92600A', label: '宣讲会' },
  club: { bg: '#F5F3FF', border: '#DDD6FE', text: '#5B21B6', label: '社团' },
  exam: { bg: '#FFF1F2', border: '#FECDD3', text: '#BE123C', label: '考试' },
};

export function TimetableView({
  slots,
  onSelect,
}: {
  slots: TimetableSlot[];
  onSelect?: (slot: TimetableSlot) => void;
}) {
  return (
    <div className="rounded-2xl border border-hohai-100 bg-white p-2 shadow-soft">
      <div className="grid grid-cols-[22px_repeat(7,1fr)] gap-x-0.5">
        <div />
        {WEEKDAYS.map((w, i) => (
          <div
            key={w}
            className={cn(
              'rounded-md py-1 text-center text-[9.5px] font-semibold',
              i >= 5 ? 'text-ink-300' : 'text-ink-500',
            )}
          >
            {w.replace('周', '')}
          </div>
        ))}
      </div>

      <div className="mt-0.5 grid grid-cols-[22px_repeat(7,1fr)]">
        <div>
          {SLOT_TIMES.map((t, i) => (
            <div key={t} className="flex items-start justify-end pr-1 text-[7.5px] text-ink-300" style={{ height: ROW }}>
              {i % 2 === 0 ? t : ''}
            </div>
          ))}
        </div>
        {WEEKDAYS.map((_, dayIdx) => {
          const day = dayIdx + 1;
          const daySlots = slots.filter((s) => s.weekday === day);
          return (
            <div key={day} className="relative border-l border-hohai-50" style={{ height: ROW * SLOT_TIMES.length }}>
              {SLOT_TIMES.map((t, i) => (
                <div
                  key={t}
                  className={cn('border-b border-dashed border-hohai-50/80', i >= 4 && i <= 5 && 'bg-hohai-50/25')}
                  style={{ height: ROW }}
                />
              ))}
              {daySlots.map((slot) => {
                const style = TYPE_STYLE[slot.slotType];
                const height = (slot.endSlot - slot.startSlot + 1) * ROW - 4;
                return (
                  <button
                    key={slot.id}
                    onClick={() => onSelect?.(slot)}
                    className="absolute inset-x-[1px] overflow-hidden rounded-md border px-1 py-1 text-left transition active:scale-[0.98]"
                    style={{
                      top: (slot.startSlot - 1) * ROW + 2,
                      height,
                      background: style.bg,
                      borderColor: style.border,
                      color: style.text,
                      boxShadow: '0 2px 6px -4px rgba(11,27,43,0.35)',
                    }}
                  >
                    <div className="line-2 text-[8px] font-bold leading-[1.25]">{slot.name}</div>
                    {height > 56 && <div className="mt-0.5 truncate text-[7px] opacity-70">{slot.location}</div>}
                    {height > 84 && <div className="mt-auto truncate text-[6.5px] opacity-60">{slot.teacher}</div>}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex items-center justify-center gap-3 border-t border-hohai-50 pt-2">
        {Object.entries(TYPE_STYLE).map(([key, val]) => (
          <span key={key} className="flex items-center gap-1 text-[8.5px] text-ink-400">
            <i className="h-2 w-2 rounded-sm" style={{ background: val.bg, border: `1px solid ${val.border}` }} />
            {val.label}
          </span>
        ))}
      </div>
    </div>
  );
}
