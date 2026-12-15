import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarPlus,
  DoorOpen,
  MapPin,
  User,
} from 'lucide-react';
import { BackHeader, Card, SectionHeader, Sheet, Tag } from '../components/ui';
import { TimetableView } from '../components/TimetableView';
import { CourseSearchBar } from '../components/CourseSearch';
import { useApp } from '../store/AppProvider';
import { SLOT_TIMES, WEEKDAYS } from '../shared/constants';
import { joinAuditGroup, listCourses, listTimetable } from '../services/dataService';
import type { CampusId, TimetableSlot } from '../shared/types';

const SLOT_TYPE_LABEL: Record<TimetableSlot['slotType'], string> = {
  course: '课程',
  career_talk: '宣讲会',
  club: '社团活动',
  exam: '考试',
};

const SLOT_TYPE_META: Record<TimetableSlot['slotType'], { color: string; bg: string }> = {
  course: { color: '#004B97', bg: '#EAF3FB' },
  career_talk: { color: '#92600A', bg: '#FFF7E6' },
  club: { color: '#5B21B6', bg: '#F5F3FF' },
  exam: { color: '#BE123C', bg: '#FFF1F2' },
};

const ROOM_POOL: Record<CampusId, { room: string; seats: number; walk: string }[]> = {
  jiangning: [
    { room: '博学楼 305 智慧教室', seats: 48, walk: '3 分钟' },
    { room: '励学楼 210 研讨室', seats: 24, walk: '5 分钟' },
    { room: '致用楼 402 自习室', seats: 60, walk: '8 分钟' },
  ],
  xikanglu: [
    { room: '闻天馆 302 报告厅', seats: 66, walk: '2 分钟' },
    { room: '工程馆 205 研讨室', seats: 30, walk: '4 分钟' },
    { room: '北教 401 自习室', seats: 54, walk: '6 分钟' },
  ],
  changzhou: [
    { room: '中央书院 201 研讨室', seats: 36, walk: '3 分钟' },
    { room: '公共教学楼 A 栋 305', seats: 58, walk: '5 分钟' },
    { room: '公共教学楼 B 栋 402', seats: 48, walk: '7 分钟' },
  ],
};

function todayWeekday(): number {
  const day = new Date().getDay();
  return day === 0 ? 7 : day;
}

export function Timetable() {
  const navigate = useNavigate();
  const { rev, campusId, bump, toast } = useApp();
  const slots = useMemo(() => listTimetable(), [rev]);
  const courses = useMemo(() => listCourses(), [rev]);
  const [detail, setDetail] = useState<TimetableSlot | null>(null);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);
  const [visibleSlots, setVisibleSlots] = useState<TimetableSlot[]>(slots);

  const courseCount = visibleSlots.filter((s) => s.slotType === 'course').length;
  const talkCount = visibleSlots.filter((s) => s.slotType === 'career_talk').length;
  const weekday = todayWeekday();

  const credits = useMemo(() => {
    const names = new Set(visibleSlots.filter((s) => s.slotType === 'course').map((s) => s.name));
    return courses.filter((c) => names.has(c.name)).reduce((sum, c) => sum + c.credits, 0);
  }, [visibleSlots, courses]);

  const gapRooms = useMemo(() => {
    /* 基于当前周实际可见排课计算当日占用，避免非本周课程误占空闲时段 */
    const todays = visibleSlots.filter((s) => s.weekday === weekday);
    const freeSlots: number[] = [];
    for (let i = 1; i <= SLOT_TIMES.length; i += 1) {
      if (!todays.some((s) => i >= s.startSlot && i <= s.endSlot)) freeSlots.push(i);
    }
    const runs: { start: number; end: number }[] = [];
    freeSlots.forEach((i) => {
      const last = runs[runs.length - 1];
      if (last && i === last.end + 1) last.end = i;
      else runs.push({ start: i, end: i });
    });
    const rooms = ROOM_POOL[campusId];
    const rows = runs
      .filter((r) => r.end - r.start >= 1)
      .slice(0, 3)
      .map((r, idx) => ({
        ...rooms[idx % rooms.length],
        time: `${SLOT_TIMES[r.start - 1]}-${SLOT_TIMES[r.end] ?? '22:00'}`,
      }));
    /* 晚间兜底仅在第 9~11 节无任何排课 / 宣讲 / 作业时推荐 */
    const eveningBusy = [9, 10, 11].some((i) => todays.some((s) => i >= s.startSlot && i <= s.endSlot));
    const fallbackTimes = eveningBusy ? [] : ['18:30-20:20', '20:20-21:15', '21:15 后'];
    rooms.slice(rows.length).forEach((room, idx) => {
      const time = fallbackTimes[idx];
      if (time) rows.push({ ...room, time });
    });
    return rows;
  }, [visibleSlots, weekday, campusId]);

  return (
    <div className="pb-6">
      <BackHeader
        title="课表旁听"
        subtitle={`${WEEKDAYS[weekday - 1]} · 点击格子看详情`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={() => navigate('/academics?tab=career')}
            className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
          >
            <BriefcaseBusiness size={12} />
            宣讲会
          </button>
        }
      />

      <div className="px-3 pt-2">
        <CourseSearchBar
          onAiPick={() => navigate('/academics?tab=courses&pick=1')}
          onHighlight={setHighlightIds}
        />
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Card className="px-2 py-2.5 text-center">
            <div className="tnum text-[20px] font-black leading-none text-hohai-700">{courseCount}</div>
            <div className="mt-1 text-[9px] text-ink-400">本周课程</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="tnum text-[20px] font-black leading-none text-[#B45309]">{talkCount}</div>
            <div className="mt-1 text-[9px] text-ink-400">宣讲会</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="tnum text-[20px] font-black leading-none text-ok">{credits}</div>
            <div className="mt-1 text-[9px] text-ink-400">学分</div>
          </Card>
        </div>

        <div className="mt-3">
          <TimetableView
            slots={slots}
            onSelect={setDetail}
            highlightIds={highlightIds}
            onVisibleChange={setVisibleSlots}
          />
        </div>

        <SectionHeader
          className="mt-3"
          title="空教室推荐"
          subtitle={`依据${WEEKDAYS[weekday - 1]}课表空隙生成 · 共 ${gapRooms.length} 间`}
          icon={<DoorOpen size={13} className="text-hohai-600" />}
        />
        <div className="space-y-2">
          {gapRooms.map((room) => (
            <Card key={room.room} className="flex items-center gap-2.5 p-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0E6B4F]">
                <DoorOpen size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11.5px] font-semibold text-ink-800">{room.room}</div>
                <div className="mt-0.5 truncate text-[9px] text-ink-400">
                  {room.time} · {room.seats} 个座位 · 步行 {room.walk}
                </div>
              </div>
              <Tag color="#0E6B4F" bg="#ECFDF5">
                可自习
              </Tag>
            </Card>
          ))}
        </div>

        <Card
          className="mt-3 flex items-center gap-2.5 bg-gradient-to-r from-[#F3F8FC] to-white p-3"
          onClick={() => navigate('/academics?tab=career')}
        >
          <BriefcaseBusiness size={17} className="shrink-0 text-hohai-600" />
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] font-semibold text-ink-800">宣讲会与校招岗位</div>
            <div className="mt-0.5 text-[9px] text-ink-400">加入课表后会在这里同步显示，并标注为宣讲会</div>
          </div>
          <ArrowRight size={14} className="shrink-0 text-ink-300" />
        </Card>
      </div>

      <Sheet open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.name ?? '课程详情'}>
        {detail && (
          <>
            <div className="space-y-1.5 rounded-xl bg-hohai-50/70 p-3 text-[10.5px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-ink-400">
                  <User size={11} />
                  任课教师
                </span>
                <span className="font-medium text-ink-700">{detail.teacher}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-ink-400">
                  <CalendarPlus size={11} />
                  上课周次
                </span>
                <span className="font-medium text-ink-700">{detail.weeks}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-ink-400">
                  <MapPin size={11} />
                  上课地点
                </span>
                <span className="font-medium text-ink-700">{detail.location}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">课程类型</span>
                <Tag color={SLOT_TYPE_META[detail.slotType].color} bg={SLOT_TYPE_META[detail.slotType].bg}>
                  {SLOT_TYPE_LABEL[detail.slotType]}
                </Tag>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">上课节次</span>
                <span className="font-medium text-ink-700">
                  {WEEKDAYS[detail.weekday - 1]} 第 {detail.startSlot}-{detail.endSlot} 节 ·{' '}
                  {SLOT_TIMES[detail.startSlot - 1]} 起
                </span>
              </div>
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-ink-400">旁听不占学分，请提前与任课教师确认座位。</p>
            {detail.slotType === 'course' ? (
              <button
                onClick={() => {
                  if (!detail) return;
                  const res = joinAuditGroup(detail);
                  toast(res.ok ? `已加入「${detail.name}」旁听组队，${detail.location}记得提前到场` : res.message, res.ok ? 'success' : 'error');
                  if (res.ok) bump();
                  setDetail(null);
                }}
                className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.98]"
              >
                <CalendarPlus size={13} />
                加入旁听
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-hohai-50 px-3 py-2 text-center text-[9.5px] text-ink-400">
                该节次为{SLOT_TYPE_LABEL[detail.slotType]}，不参与旁听组队
              </p>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
