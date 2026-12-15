import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TimetableSlot } from '../shared/types';
import { SLOT_TIMES, WEEKDAYS } from '../shared/constants';
import { addDays, formatIsoDate, formatMonthDay, matchTeachingWeek, mondayOf, weekInfoOfMonday } from '../shared/calendar';
import { cn } from '../shared/utils';

const ROW = 44;
const YEAR_OPTIONS = [2026, 2027];
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => i + 1);

const TYPE_STYLE: Record<TimetableSlot['slotType'], { bg: string; border: string; text: string; label: string }> = {
  course: { bg: '#EAF3FB', border: '#BBDDF2', text: '#004B97', label: '课程' },
  career_talk: { bg: '#FFF7E6', border: '#F3D19B', text: '#92600A', label: '宣讲会' },
  club: { bg: '#F5F3FF', border: '#DDD6FE', text: '#5B21B6', label: '社团' },
  exam: { bg: '#FFF1F2', border: '#FECDD3', text: '#BE123C', label: '考试' },
};

/** 选中月份的第一个真实日历周（周一开始，至少落在该月） */
function firstWeekStartOfMonth(year: number, month: number): Date {
  let monday = mondayOf(new Date(year, month - 1, 1));
  if (monday.getMonth() !== month - 1) monday = addDays(monday, 7);
  return monday;
}

interface SlotLayout {
  left: number;
  width: number;
}

/**
 * 同日重叠节次自动并排等分宽度：同一天内按时间簇分列，绝不互相覆盖。
 * 返回每个 slot 的 left / width 百分比。
 */
function layoutDaySlots(daySlots: TimetableSlot[]): Map<string, SlotLayout> {
  const layout = new Map<string, SlotLayout>();
  const sorted = [...daySlots].sort((a, b) => a.startSlot - b.startSlot || a.endSlot - b.endSlot);

  let cluster: TimetableSlot[] = [];
  let clusterEnd = 0;

  const flushCluster = () => {
    if (!cluster.length) return;
    const columnEnds: number[] = [];
    const columnOf = new Map<string, number>();
    cluster.forEach((slot) => {
      let col = columnEnds.findIndex((end) => end < slot.startSlot);
      if (col === -1) {
        col = columnEnds.length;
        columnEnds.push(slot.endSlot);
      } else {
        columnEnds[col] = slot.endSlot;
      }
      columnOf.set(slot.id, col);
    });
    const cols = columnEnds.length;
    cluster.forEach((slot) => {
      const col = columnOf.get(slot.id) ?? 0;
      layout.set(slot.id, { left: (col * 100) / cols, width: 100 / cols });
    });
    cluster = [];
    clusterEnd = 0;
  };

  sorted.forEach((slot) => {
    if (cluster.length && slot.startSlot > clusterEnd) flushCluster();
    cluster.push(slot);
    clusterEnd = Math.max(clusterEnd, slot.endSlot);
  });
  flushCluster();
  return layout;
}

export function TimetableView({
  slots,
  onSelect,
  highlightIds = [],
  onVisibleChange,
}: {
  slots: TimetableSlot[];
  onSelect?: (slot: TimetableSlot) => void;
  /** 课程搜索结果对应的课表格高亮 */
  highlightIds?: string[];
  /** 通知父级当前周实际显示的排课，用于统计卡片联动 */
  onVisibleChange?: (visible: TimetableSlot[]) => void;
}) {
  const now = new Date();
  const initialYear = now.getFullYear() >= 2027 ? 2027 : 2026;
  const [year, setYear] = useState(initialYear);
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [weekStart, setWeekStart] = useState(() => mondayOf(now));

  const weekInfo = useMemo(() => weekInfoOfMonday(weekStart), [weekStart]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const highlighted = useMemo(() => new Set(highlightIds), [highlightIds]);

  const visibleSlots = useMemo(() => {
    const mondayIso = formatIsoDate(weekStart);
    if (weekInfo.week !== null) {
      return slots.filter((s) => matchTeachingWeek(s.weeks, weekInfo.week as number, mondayIso));
    }
    /* 假期：常规学期课程隐藏，仅保留绑定本周的一对一日程 */
    return slots.filter((s) => s.slotType !== 'course' && s.weeks === `周次 ${mondayIso}`);
  }, [slots, weekInfo.week, weekStart]);

  useEffect(() => {
    onVisibleChange?.(visibleSlots);
  }, [visibleSlots, onVisibleChange]);

  const shiftWeek = (delta: number) => {
    const next = addDays(weekStart, delta * 7);
    setWeekStart(next);
    setYear(next.getFullYear() >= 2027 ? 2027 : 2026);
    setMonth(next.getMonth() + 1);
  };

  const jumpMonth = (value: number) => {
    setMonth(value);
    setWeekStart(firstWeekStartOfMonth(year, value));
  };

  const jumpYear = (value: number) => {
    setYear(value);
    setWeekStart(firstWeekStartOfMonth(value, month));
  };

  return (
    <div className="rounded-2xl border border-hohai-100 bg-white p-2 shadow-soft">
      <div className="flex flex-wrap items-center gap-1">
        <select
          value={year}
          onChange={(e) => jumpYear(Number(e.target.value))}
          className="h-7 rounded-lg border border-hohai-100 bg-white px-1 text-[9.5px] font-semibold text-ink-600"
          aria-label="选择年份"
        >
          {YEAR_OPTIONS.map((y) => (
            <option key={y} value={y}>
              {y} 年
            </option>
          ))}
        </select>
        <select
          value={month}
          onChange={(e) => jumpMonth(Number(e.target.value))}
          className="h-7 rounded-lg border border-hohai-100 bg-white px-1 text-[9.5px] font-semibold text-ink-600"
          aria-label="选择月份"
        >
          {MONTH_OPTIONS.map((m) => (
            <option key={m} value={m}>
              {m} 月
            </option>
          ))}
        </select>
        <span className="rounded-full bg-hohai-50 px-2 py-[3px] text-[8.5px] text-ink-400">
          {visibleSlots.length} 个排课
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button
            onClick={() => shiftWeek(-1)}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-hohai-50 text-hohai-700 active:scale-95"
            aria-label="上一周"
          >
            <ChevronLeft size={12} />
          </button>
          <span className="tnum rounded-md bg-hohai-700 px-1.5 py-[3px] text-[9px] font-semibold text-white">
            {weekInfo.week !== null
              ? `第 ${weekInfo.week} 周 · ${weekInfo.week % 2 === 1 ? '单周' : '双周'}`
              : weekInfo.holiday ?? '假期'}
          </span>
          <button
            onClick={() => shiftWeek(1)}
            className="flex h-6 w-6 items-center justify-center rounded-md bg-hohai-50 text-hohai-700 active:scale-95"
            aria-label="下一周"
          >
            <ChevronRight size={12} />
          </button>
        </div>
      </div>
      <div className="mb-1 mt-1 px-0.5 text-[8px] text-ink-300">
        {formatMonthDay(weekDays[0])} - {formatMonthDay(weekDays[6])} · 周一至周日真实日历周 · 假期自动隐藏学期课程
      </div>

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
            <div className="tnum text-[7px] font-normal text-ink-300">{formatMonthDay(weekDays[i])}</div>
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
          const daySlots = visibleSlots.filter((s) => s.weekday === day);
          const layout = layoutDaySlots(daySlots);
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
                const active = highlighted.has(slot.id);
                const pos = layout.get(slot.id) ?? { left: 0, width: 100 };
                return (
                  <button
                    key={slot.id}
                    onClick={() => onSelect?.(slot)}
                    className={cn(
                      'absolute overflow-hidden rounded-md border px-1 py-1 text-left transition active:scale-[0.98]',
                      active && 'z-10 ring-2 ring-[#F59E0B] ring-offset-1',
                    )}
                    style={{
                      top: (slot.startSlot - 1) * ROW + 2,
                      height,
                      left: `calc(${pos.left}% + 1px)`,
                      width: `calc(${pos.width}% - 2px)`,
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
