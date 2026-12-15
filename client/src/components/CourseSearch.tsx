import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Search, Sparkles } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { WEEKDAYS } from '../shared/constants';
import { joinAuditGroup, listCourses, listTimetable } from '../services/dataService';
import type { TimetableSlot } from '../shared/types';

/** 课表顶部「左搜索课程 · 右 AI 选课」：课程名 / 教师 / 教室实时检索并高亮课表格 */
export function CourseSearchBar({
  onAiPick,
  onHighlight,
}: {
  onAiPick: () => void;
  onHighlight: (ids: string[]) => void;
}) {
  const { rev, toast, bump } = useApp();
  const [keyword, setKeyword] = useState('');
  const courses = useMemo(() => listCourses(), [rev]);
  const slots = useMemo(() => listTimetable(), [rev]);

  const kw = keyword.trim().toLowerCase();

  const courseResults = useMemo(() => {
    if (!kw) return [];
    return courses
      .filter((c) => {
        if ([c.name, c.teacher, c.college].some((t) => t.toLowerCase().includes(kw))) return true;
        return slots.some((s) => s.name === c.name && s.location.toLowerCase().includes(kw));
      })
      .slice(0, 4)
      .map((course) => ({ course, matches: slots.filter((s) => s.name === course.name) }));
  }, [kw, courses, slots]);

  const extraSlots = useMemo(() => {
    if (!kw) return [];
    const known = new Set(courseResults.map((r) => r.course.name));
    return slots
      .filter((s) => !known.has(s.name) && [s.name, s.teacher, s.location].some((t) => t.toLowerCase().includes(kw)))
      .slice(0, 3);
  }, [kw, slots, courseResults]);

  useEffect(() => {
    if (!kw) {
      onHighlight([]);
      return;
    }
    onHighlight(
      slots
        .filter((s) => [s.name, s.teacher, s.location].some((t) => t.toLowerCase().includes(kw)))
        .map((s) => s.id),
    );
  }, [kw, slots, onHighlight]);

  const join = (slot?: TimetableSlot) => {
    if (!slot) {
      toast('该课程本周暂无排课，可到课程百科查看详情', 'info');
      return;
    }
    const res = joinAuditGroup(slot);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <div className="rounded-2xl border border-hohai-100 bg-white p-2 shadow-soft">
      <div className="flex items-center gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg bg-hohai-50 px-2 py-1.5">
          <Search size={13} className="shrink-0 text-hohai-500" />
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索课程名 / 教师 / 教室"
            className="min-w-0 flex-1 bg-transparent text-[11px] text-ink-800 placeholder:text-ink-300 outline-none"
          />
          {keyword && (
            <button onClick={() => setKeyword('')} className="shrink-0 text-[9px] text-ink-400">
              清空
            </button>
          )}
        </div>
        <button
          onClick={onAiPick}
          className="flex shrink-0 items-center gap-1 rounded-lg hohai-gradient px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
        >
          <Sparkles size={12} />
          AI 选课
        </button>
      </div>

      {kw && (
        <div className="mt-1.5 space-y-1">
          {courseResults.length === 0 && extraSlots.length === 0 && (
            <p className="rounded-lg bg-hohai-50/70 px-2 py-1.5 text-[9.5px] text-ink-400">
              未找到匹配课程，试试「水力学」「张教授」或「博学楼」
            </p>
          )}
          {courseResults.map(({ course, matches: courseSlots }) => {
            const first = courseSlots[0];
            return (
              <div key={course.id} className="flex items-center gap-1.5 rounded-lg bg-hohai-50/70 px-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10.5px] font-semibold text-ink-800">{course.name}</div>
                  <div className="mt-0.5 truncate text-[8.5px] text-ink-400">
                    {course.teacher} · {course.college}
                    {first ? ` · ${WEEKDAYS[first.weekday - 1]} 第 ${first.startSlot}-${first.endSlot} 节 · ${first.location}` : ' · 本周无排课'}
                  </div>
                </div>
                <button
                  onClick={() => join(first)}
                  className="flex shrink-0 items-center gap-0.5 rounded-md bg-white px-1.5 py-1 text-[8.5px] font-semibold text-hohai-700 active:scale-95"
                >
                  <CalendarPlus size={9} />
                  加入旁听组队
                </button>
              </div>
            );
          })}
          {extraSlots.map((slot) => (
            <div key={slot.id} className="flex items-center gap-1.5 rounded-lg bg-hohai-50/70 px-2 py-1.5">
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10.5px] font-semibold text-ink-800">{slot.name}</div>
                <div className="mt-0.5 truncate text-[8.5px] text-ink-400">
                  {slot.teacher} · {WEEKDAYS[slot.weekday - 1]} 第 {slot.startSlot}-{slot.endSlot} 节 · {slot.location}
                </div>
              </div>
              <button
                onClick={() => join(slot)}
                className="flex shrink-0 items-center gap-0.5 rounded-md bg-white px-1.5 py-1 text-[8.5px] font-semibold text-hohai-700 active:scale-95"
              >
                <CalendarPlus size={9} />
                加入旁听组队
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
