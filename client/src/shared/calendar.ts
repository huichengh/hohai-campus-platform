/**
 * 全站唯一校历源：课表年月周、每日早报、日期表头共用。
 * 2026 秋季第 1 周起于 2026-08-31（周一），2027 春季第 1 周起于 2027-02-22（周一）。
 */

export interface TermInfo {
  name: string;
  start: Date;
  weeks: number;
  breakLabel: string;
}

export const DAY_MS = 86400000;
export const WEEK_MS = 7 * DAY_MS;

export function mondayOf(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay() === 0 ? 7 : copy.getDay();
  copy.setDate(copy.getDate() - (day - 1));
  return copy;
}

export function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function formatMonthDay(date: Date): string {
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

/** 本地时区 YYYY-MM-DD，用于一次性日程绑定具体日历周 */
export function formatIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const TERMS: TermInfo[] = [
  { name: '2026 秋季学期', start: mondayOf(new Date(2026, 8, 1)), weeks: 18, breakLabel: '寒假假期' },
  { name: '2027 春季学期', start: mondayOf(new Date(2027, 1, 23)), weeks: 18, breakLabel: '暑假假期' },
];

/** 指定周一所在教学周；假期返回 null 并给出假期标签 */
export function weekInfoOfMonday(monday: Date): {
  week: number | null;
  termName: string | null;
  holiday: string | null;
} {
  const target = mondayOf(monday).getTime();
  for (const term of TERMS) {
    const start = term.start.getTime();
    const end = start + term.weeks * WEEK_MS;
    if (target >= start && target < end) {
      return {
        week: Math.floor((target - start) / WEEK_MS) + 1,
        termName: term.name,
        holiday: null,
      };
    }
  }
  const firstStart = TERMS[0].start.getTime();
  if (target < firstStart) return { week: null, termName: null, holiday: '秋季学期未开始' };
  for (let i = 0; i < TERMS.length - 1; i += 1) {
    const end = TERMS[i].start.getTime() + TERMS[i].weeks * WEEK_MS;
    const next = TERMS[i + 1].start.getTime();
    if (target >= end && target < next) return { week: null, termName: null, holiday: TERMS[i].breakLabel };
  }
  return { week: null, termName: null, holiday: TERMS[TERMS.length - 1].breakLabel };
}

/** 今日校历：教学周（含单双周）或假期标签 */
export function teachingCalendar(now = new Date()): {
  label: string;
  week: number | null;
  termName: string | null;
  holiday: string | null;
} {
  const monday = mondayOf(now);
  const info = weekInfoOfMonday(monday);
  if (info.week === null) {
    return { label: info.holiday ?? '假期中', week: null, termName: null, holiday: info.holiday };
  }
  return {
    label: `第 ${info.week} 教学周（${info.week % 2 === 1 ? '单' : '双'}周）`,
    week: info.week,
    termName: info.termName,
    holiday: null,
  };
}

/** weeks 字段匹配：1-16 周 / 单周 / 双周 / 本周 / 第 16 周 / 周次 YYYY-MM-DD */
export function matchTeachingWeek(weeks: string, week: number, weekMondayIso?: string): boolean {
  const text = (weeks || '').trim();
  if (!text) return true;
  /* 一次性日程绑定具体日历周：仅在该周周一完全一致时命中，假期周同样可展示 */
  if (text.startsWith('周次 ')) {
    return Boolean(weekMondayIso) && text === `周次 ${weekMondayIso}`;
  }
  const ranges = text.match(/(\d+)\s*[-~至]\s*(\d+)/);
  if (ranges) {
    const from = Number(ranges[1]);
    const to = Number(ranges[2]);
    if (week < from || week > to) return false;
    if (/单/.test(text) && week % 2 === 0) return false;
    if (/双/.test(text) && week % 2 === 1) return false;
    return true;
  }
  if (/本周|每周|全周/.test(text)) return true;
  const single = text.match(/第?\s*(\d+)\s*周/);
  if (single) return Number(single[1]) === week;
  return true;
}

/** 考研初试倒计时：考试当日按 23:59:59 比较，当天返回 0（今日开考） */
export function daysToExam(now = new Date()): number {
  let exam = new Date(now.getFullYear(), 11, 19, 23, 59, 59, 999);
  if (exam.getTime() < now.getTime()) exam = new Date(now.getFullYear() + 1, 11, 19, 23, 59, 59, 999);
  if (
    exam.getFullYear() === now.getFullYear() &&
    exam.getMonth() === now.getMonth() &&
    exam.getDate() === now.getDate()
  ) {
    return 0;
  }
  return Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / DAY_MS));
}
