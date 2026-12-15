import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Bot,
  Check,
  ChevronRight,
  Clock,
  DoorOpen,
  Minus,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Timer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BackHeader, Card, Modal, ProgressBar, Segmented, Sheet, Tag, inputClass } from '../components/ui';
import { AttachmentUploader } from '../components/AttachmentUploader';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS } from '../shared/constants';
import { CAMPUS_NAME, cn, localToday } from '../shared/utils';
import {
  calibrateStudySeats,
  checkInStudy,
  completeFocusSession,
  getCalibratedLibrarySeats,
  getStudyTodayState,
  notifySeatReminder,
  requestEmptyRoom,
} from '../services/dataService';
import type { AttachmentItem, CampusId } from '../shared/types';

const FOCUS_MODES = [
  { minutes: 25, label: '25 分钟' },
  { minutes: 45, label: '45 分钟' },
  { minutes: 5, label: '5 分钟' },
];

/** 空教室推荐独立常量：不依赖地图地标精简 */
const EMPTY_ROOM_SPOTS: Record<CampusId, { id: string; name: string }[]> = {
  jiangning: [
    { id: 'jn_boxue', name: '博学楼' },
    { id: 'jn_zhiyong', name: '致用楼' },
  ],
  xikanglu: [
    { id: 'xk_wentian', name: '闻天馆' },
    { id: 'xk_beijiao', name: '北教' },
  ],
  changzhou: [
    { id: 'cz_shuyuan', name: '中央书院' },
    { id: 'cz_gongjiao_a', name: '公共教学楼 A 栋' },
  ],
};

const TREND_META: Record<'up' | 'down' | 'flat', { label: string; color: string; bg: string }> = {
  up: { label: '余位回升', color: '#0E9F6E', bg: '#ECFDF5' },
  down: { label: '持续下降', color: '#BE123C', bg: '#FFF1F2' },
  flat: { label: '基本持平', color: '#51677D', bg: '#F1F5F9' },
};

function TrendIcon({ trend }: { trend: 'up' | 'down' | 'flat' }) {
  const color = TREND_META[trend].color;
  if (trend === 'up') return <TrendingUp size={12} style={{ color }} />;
  if (trend === 'down') return <TrendingDown size={12} style={{ color }} />;
  return <Minus size={12} style={{ color }} />;
}

function seatColor(available: number, total: number): string {
  const ratio = total > 0 ? available / total : 0;
  if (ratio > 0.35) return '#0E9F6E';
  if (ratio > 0.15) return '#F59E0B';
  return '#F43F5E';
}

const REMIND_KEY = 'szz.seatReminders';
const pomoKey = (userId: string) => `szz.pomodoro.${userId}`;

type FocusMode = '25' | '45' | '5' | 'custom';

interface PomoSnapshot {
  mode: FocusMode;
  minutes: number;
  running: boolean;
  deadline: number;
  spotId?: string;
  spotName?: string;
  campusId?: CampusId;
}

function readPomo(userId: string): PomoSnapshot | null {
  try {
    const raw = sessionStorage.getItem(pomoKey(userId));
    return raw ? (JSON.parse(raw) as PomoSnapshot) : null;
  } catch {
    return null;
  }
}

function readReminders(): string[] {
  try {
    const raw = localStorage.getItem(REMIND_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function clockNow(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function StudySeats() {
  const navigate = useNavigate();
  const { campusId, rev, switchCampus, bump, toast, user, role } = useApp();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [calibrated, setCalibrated] = useState<Record<string, boolean>>({});
  const [borrowed, setBorrowed] = useState<Record<string, boolean>>({});

  /* 番茄专注：按账号持久化，目标截止时间戳驱动倒计时 */
  const savedPomo = useMemo(() => readPomo(user.id), [user.id]);
  const [focusMinutes, setFocusMinutes] = useState(savedPomo?.minutes ?? 25);
  const [focusMode, setFocusMode] = useState<FocusMode>(savedPomo?.mode ?? '25');
  const [customMinutes, setCustomMinutes] = useState(String(savedPomo?.minutes ?? 60));
  const [remain, setRemain] = useState(() =>
    savedPomo ? Math.max(0, savedPomo.deadline - Date.now()) : 25 * 60 * 1000,
  );
  const [running, setRunning] = useState(savedPomo?.running ?? false);
  const [deadline, setDeadline] = useState(savedPomo?.deadline ?? 0);
  const [focusSpot, setFocusSpot] = useState<{ id: string; name: string } | null>(
    savedPomo?.spotId ? { id: savedPomo.spotId, name: savedPomo.spotName ?? '图书馆' } : null,
  );
  const restoredRef = useRef(false);
  const [reminders, setReminders] = useState<string[]>(() => readReminders());
  const [refreshAt, setRefreshAt] = useState(() => new Date());

  /* 空教室借用表单 */
  const [borrowTarget, setBorrowTarget] = useState<{ room: string; time: string } | null>(null);
  const [borrowAttachments, setBorrowAttachments] = useState<AttachmentItem[]>([]);
  const [borrowForm, setBorrowForm] = useState({
    date: localToday(),
    period: '18:30-21:30',
    people: '4',
    reason: '',
    contact: '',
  });

  /* 校准弹窗 */
  const [calTarget, setCalTarget] = useState<{ id: string; name: string; total: number; current: number } | null>(null);
  const [calValue, setCalValue] = useState('');

  /* 重进页面时按今日打卡 / 校准记录与已提交的借用申请回显按钮状态 */
  useEffect(() => {
    const today = getStudyTodayState(campusId);
    const toMap = (ids: string[]) => ids.reduce<Record<string, boolean>>((m, id) => ({ ...m, [id]: true }), {});
    setChecked(toMap(today.checked));
    setCalibrated(toMap(today.calibrated));
    setBorrowed(toMap(today.borrowedRooms));
  }, [campusId, rev]);

  /* 番茄钟状态跨页保活：模式 / 时长 / 运行态 / 截止时间 / 关联场馆 */
  useEffect(() => {
    const snapshot: PomoSnapshot = {
      mode: focusMode,
      minutes: focusMinutes,
      running,
      deadline,
      spotId: focusSpot?.id,
      spotName: focusSpot?.name,
      campusId,
    };
    try {
      sessionStorage.setItem(pomoKey(user.id), JSON.stringify(snapshot));
    } catch {
      /* 隐私模式禁用存储时静默降级 */
    }
  }, [focusMode, focusMinutes, running, deadline, focusSpot, campusId, user.id]);

  /* 离开期间番茄钟已到点：回到本页时自动补发完成记录 */
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const saved = readPomo(user.id);
    if (!saved?.running || saved.deadline > Date.now()) return;
    const spot = saved.spotId
      ? { id: saved.spotId, name: saved.spotName ?? '图书馆' }
      : { id: 'lib', name: '图书馆' };
    const res = completeFocusSession({
      campusId: saved.campusId ?? campusId,
      spotId: spot.id,
      spotName: spot.name,
      minutes: saved.minutes,
    });
    setRunning(false);
    setRemain(saved.minutes * 60 * 1000);
    toast(
      res.ok ? `离开期间 ${saved.minutes} 分钟专注已完成，${res.message}` : res.message,
      res.ok ? 'success' : 'error',
    );
    if (res.ok) bump();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* 余位每 5 分钟自动刷新，并记录最近刷新时刻 */
  useEffect(() => {
    const timer = window.setInterval(() => setRefreshAt(new Date()), 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  /* 余位提醒订阅真实持久化 */
  useEffect(() => {
    try {
      localStorage.setItem(REMIND_KEY, JSON.stringify(reminders));
    } catch {
      /* 存储受限时仅本次会话生效 */
    }
  }, [reminders]);

  const seats = useMemo(() => getCalibratedLibrarySeats(campusId), [rev, campusId, refreshAt]);

  /* 余位回升或校准后回升：对已订阅场馆推送站内通知 + toast */
  const prevSeatsRef = useRef<Record<string, number>>({});
  useEffect(() => {
    const prev = prevSeatsRef.current;
    seats.forEach((seat) => {
      const before = prev[seat.id];
      if (before !== undefined && reminders.includes(seat.id) && seat.available > before) {
        notifySeatReminder(seat.id, seat.name, seat.available);
        toast(`「${seat.name}」余位回升至 ${seat.available} 个，可以出发了`, 'success');
      }
    });
    prevSeatsRef.current = Object.fromEntries(seats.map((s) => [s.id, s.available]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, reminders]);
  const emptyRooms = useMemo(() => {
    return EMPTY_ROOM_SPOTS[campusId].map((l, idx) => ({
      id: l.id,
      name: l.name,
      room: idx === 0 ? '302 教室' : '508 教室',
      time: idx === 0 ? '18:30-21:30 空闲' : '19:00-22:00 空闲',
    }));
  }, [campusId]);

  const totalAvailable = seats.reduce((s, x) => s + x.available, 0);
  const totalSeats = seats.reduce((s, x) => s + x.total, 0);
  const best = [...seats].sort((a, b) => b.available - a.available)[0];
  const downCount = seats.filter((s) => s.trend === 'down').length;
  const overviewRatio = totalSeats > 0 ? Math.round((totalAvailable / totalSeats) * 100) : 0;

  const remind = (id: string, name: string) => {
    const on = reminders.includes(id);
    setReminders((prev) => (on ? prev.filter((x) => x !== id) : [...prev, id]));
    toast(
      on ? `已取消「${name}」的余位提醒` : `已为「${name}」设置余位提醒，空位回升时会通知你`,
      on ? 'info' : 'success',
    );
  };

  const onCheckIn = (id: string, name: string) => {
    const res = checkInStudy({ campusId, spotId: id, spotName: name });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setChecked((m) => ({ ...m, [id]: true }));
      setFocusSpot({ id, name });
      bump();
    }
  };

  /* 专注倒计时：到点自动记录一次自习并发放专注奖励 */
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, deadline - Date.now());
      setRemain(left);
      if (left > 0) return;
      window.clearInterval(timer);
      setRunning(false);
      const spot = focusSpot ?? { id: seats[0]?.id ?? 'lib', name: seats[0]?.name ?? '图书馆' };
      const res = completeFocusSession({ campusId, spotId: spot.id, spotName: spot.name, minutes: focusMinutes });
      toast(res.ok ? `${focusMinutes} 分钟专注完成！${res.message}` : res.message, res.ok ? 'success' : 'error');
      if (res.ok) bump();
      setRemain(focusMinutes * 60 * 1000);
    }, 500);
    return () => window.clearInterval(timer);
  }, [running, deadline, campusId, focusMinutes, focusSpot, seats, toast, bump]);

  const switchFocusMode = (mode: '25' | '45' | '5' | 'custom', minutes: number) => {
    const safe = Math.max(1, Math.min(180, Math.round(minutes)));
    setFocusMode(mode);
    setFocusMinutes(safe);
    setRunning(false);
    setRemain(safe * 60 * 1000);
  };

  const applyCustomMinutes = (value: string) => {
    setCustomMinutes(value);
    const minutes = Number(value);
    if (!Number.isFinite(minutes)) return;
    const safe = Math.max(1, Math.min(180, Math.round(minutes)));
    setFocusMinutes(safe);
    setRunning(false);
    setRemain(safe * 60 * 1000);
  };

  const bumpCustom = (delta: number) => {
    const next = Math.max(1, Math.min(180, (Number(customMinutes) || focusMinutes) + delta));
    applyCustomMinutes(String(next));
  };

  const startFocus = () => {
    const next = remain > 0 ? remain : focusMinutes * 60 * 1000;
    setDeadline(Date.now() + next);
    setRunning(true);
  };

  const pauseFocus = () => {
    setRunning(false);
    setRemain(Math.max(0, deadline - Date.now()));
  };

  const resetFocus = () => {
    setRunning(false);
    setRemain(focusMinutes * 60 * 1000);
  };

  /* 游客写操作前置拦截：校准与借用打开前先完成认证 */
  const guardGuest = (): boolean => {
    if (role !== 'guest') return false;
    toast('请先到「我的」完成统一认证登录', 'error');
    navigate('/profile');
    return true;
  };

  const openCalibrate = (id: string, name: string, total: number, current: number) => {
    if (guardGuest()) return;
    setCalTarget({ id, name, total, current });
    setCalValue(String(current));
  };

  const adjustCal = (delta: number) => {
    setCalValue((v) => String(Math.max(0, Math.min(calTarget?.total ?? 0, (Number(v) || 0) + delta))));
  };

  const confirmCalibrate = () => {
    if (!calTarget) return;
    const value = Number(calValue);
    if (!Number.isInteger(value) || value < 0 || value > calTarget.total) {
      toast(`请输入 0 ~ ${calTarget.total} 的整数余座`, 'error');
      return;
    }
    const res = calibrateStudySeats({ campusId, spotId: calTarget.id, spotName: calTarget.name, available: value });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setCalibrated((m) => ({ ...m, [calTarget.id]: true }));
      setCalTarget(null);
      bump();
    }
  };

  const focusLeft = Math.max(0, remain);
  const focusClock = `${String(Math.floor(focusLeft / 60000)).padStart(2, '0')}:${String(
    Math.floor((focusLeft % 60000) / 1000),
  ).padStart(2, '0')}`;
  const focusProgress = Math.round((1 - focusLeft / (focusMinutes * 60 * 1000)) * 100);
  const focusName = focusSpot?.name ?? seats[0]?.name ?? '图书馆';

  const submitBorrow = () => {
    if (!borrowTarget) return;
    if (guardGuest()) return;
    if (borrowForm.date < localToday()) {
      toast('借用日期不能早于今天', 'error');
      return;
    }
    const people = Number(borrowForm.people);
    if (!Number.isFinite(people) || people < 1 || people > 200) {
      toast('请输入 1~200 的借用人数', 'error');
      return;
    }
    if (!borrowForm.reason.trim()) {
      toast('请填写借用事由', 'error');
      return;
    }
    if (!borrowForm.contact.trim()) {
      toast('请填写申请人联系方式', 'error');
      return;
    }
    const res = requestEmptyRoom({
      campusId,
      room: borrowTarget.room,
      time: borrowForm.period,
      date: borrowForm.date,
      people,
      reason: borrowForm.reason.trim(),
      contact: borrowForm.contact.trim(),
      attachments: borrowAttachments,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setBorrowed((m) => ({ ...m, [borrowTarget.room]: true }));
      setBorrowTarget(null);
      setBorrowAttachments([]);
      bump();
    }
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="自习余位"
        subtitle={`${CAMPUS_NAME[campusId]} · AI 余座预测`}
        onBack={() => navigate(-1)}
        right={<Tag color="#0E9F6E" bg="#ECFDF5" dot="#10B981">实时</Tag>}
      />

      <div className="px-3 pt-2">
        <Segmented<CampusId>
          value={campusId}
          onChange={switchCampus}
          options={CAMPUS_TABS.map((t) => ({ value: t.id, label: t.short }))}
        />

        <Card className="mt-2.5 overflow-hidden">
          <div className="hohai-gradient px-3.5 py-3 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-bold">
                <Bot size={14} />
                AI 余座总览
              </div>
              <span className="rounded-full bg-white/20 px-2 py-[2px] text-[9px]">{seats.length} 个自习点</span>
            </div>

            <div className="mt-2 flex items-end gap-2">
              <div className="flex items-end gap-1">
                <span className="tnum text-[30px] font-black leading-none">{totalAvailable}</span>
                <span className="pb-1 text-[10px] text-white/85">个空闲座位</span>
              </div>
              <span className="mb-1 ml-auto rounded-full bg-white/15 px-2 py-[3px] text-[9.5px]">
                总座位 {totalSeats}
              </span>
            </div>

            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white transition-all duration-500" style={{ width: `${overviewRatio}%` }} />
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-white/85">
              AI 最推荐「{best?.name ?? '图书馆主馆'}」，当前约 {best?.available ?? 0} 个空位（{best?.openText ?? '07:00-22:30'}）。
              {downCount > 0
                ? `另有 ${downCount} 个自习点余位正在下降，建议 20 分钟内出发。`
                : '整体余位平稳，可从容前往。'}
            </p>
          </div>

          <div className="flex items-center gap-2 px-3 py-2.5">
            <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-hohai-50 px-2 py-1.5">
              <Sparkles size={12} className="shrink-0 text-hohai-600" />
              <div className="min-w-0">
                <div className="text-[9px] leading-none text-ink-400">最推荐馆</div>
                <div className="mt-0.5 truncate text-[11px] font-semibold text-hohai-700">{best?.name}</div>
              </div>
            </div>
            <div className="flex flex-1 items-center gap-1.5 rounded-lg bg-hohai-50 px-2 py-1.5">
              <TrendIcon trend={downCount > seats.length / 2 ? 'down' : downCount > 0 ? 'flat' : 'up'} />
              <div className="min-w-0">
                <div className="text-[9px] leading-none text-ink-400">AI 趋势</div>
                <div className="mt-0.5 truncate text-[11px] font-semibold text-ink-700">
                  {downCount > 0 ? `${downCount} 馆余位下降` : '余位平稳回升'}
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* 番茄时间 · 专注自习 */}
        <Card className="mt-2.5 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-900">
              <Timer size={14} className="text-hohai-600" />
              番茄时间 · 专注自习
            </div>
            <Tag color="#0A6CA8" bg="#EAF3FB">
              {focusName}
            </Tag>
          </div>
          <div className="mt-2 flex gap-1">
            {FOCUS_MODES.map((mode) => {
              const key = String(mode.minutes) as '25' | '45' | '5';
              return (
                <button
                  key={mode.minutes}
                  onClick={() => switchFocusMode(key, mode.minutes)}
                  className={cn(
                    'flex-1 whitespace-nowrap rounded-lg px-1 py-1.5 text-[10px] font-semibold transition',
                    focusMode === key ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                  )}
                >
                  {mode.label}
                </button>
              );
            })}
            <button
              onClick={() => {
                setFocusMode('custom');
                applyCustomMinutes(customMinutes || String(focusMinutes));
              }}
              className={cn(
                'flex-1 whitespace-nowrap rounded-lg px-1 py-1.5 text-[10px] font-semibold transition',
                focusMode === 'custom' ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
              )}
            >
              自定义
            </button>
          </div>
          {focusMode === 'custom' && (
            <div className="mt-2 flex items-center gap-1.5 rounded-xl bg-hohai-50/70 px-2 py-1.5">
              <button
                onClick={() => bumpCustom(-5)}
                className="rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-hohai-700 active:scale-95"
              >
                -5
              </button>
              <input
                value={customMinutes}
                onChange={(e) => applyCustomMinutes(e.target.value)}
                type="number"
                min={1}
                max={180}
                className={cn(inputClass, 'h-7 w-16 px-2 text-center text-[11px]')}
              />
              <span className="text-[9px] text-ink-400">分钟（1~180）</span>
              <button
                onClick={() => bumpCustom(5)}
                className="ml-auto rounded-md bg-white px-2 py-1 text-[10px] font-semibold text-hohai-700 active:scale-95"
              >
                +5
              </button>
            </div>
          )}
          <div className="mt-2.5 flex items-center gap-2.5">
            <span className="tnum text-[30px] font-black leading-none text-hohai-700">{focusClock}</span>
            <div className="flex flex-1 items-center justify-end gap-1.5">
              <button
                onClick={running ? pauseFocus : startFocus}
                className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
              >
                {running ? <Pause size={11} /> : <Play size={11} />}
                {running ? '暂停' : '开始专注'}
              </button>
              <button
                onClick={resetFocus}
                aria-label="重置番茄钟"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-hohai-50 text-hohai-700 active:scale-95"
              >
                <RotateCcw size={12} />
              </button>
            </div>
          </div>
          <ProgressBar value={focusProgress} color="#0B84C0" height={5} className="mt-2" />
          <p className="mt-1.5 text-[9px] leading-relaxed text-ink-400">
            完成一轮专注自动记录自习并 +5 浪花（每日上限 2 次），点下方「自习打卡」可同步切换关联场馆。
          </p>
        </Card>

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">各馆实时余位</h3>
          <span className="tnum text-[10px] text-ink-400">实时更新于 {clockNow(refreshAt)}</span>
        </div>

        <div className="space-y-2">
          {seats.map((seat) => {
            const meta = TREND_META[seat.trend];
            const color = seatColor(seat.available, seat.total);
            const pct = seat.total > 0 ? Math.round((seat.available / seat.total) * 100) : 0;
            return (
              <Card key={seat.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[13px] font-semibold text-ink-800">{seat.name}</span>
                      <TrendIcon trend={seat.trend} />
                    </div>
                    <div className="mt-1 flex items-center gap-1 text-[10px] text-ink-400">
                      <Clock size={10} />
                      {seat.openText}
                      <span className="text-ink-300">·</span>
                      <span>余位占比 {pct}%</span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="flex items-baseline justify-end gap-0.5">
                      <span className="tnum text-[21px] font-black leading-none" style={{ color }}>
                        {seat.available}
                      </span>
                      <span className="text-[9.5px] text-ink-400">/ {seat.total}</span>
                    </div>
                    <div className="mt-0.5 text-[9px] text-ink-300">当前余座</div>
                  </div>
                </div>

                <ProgressBar value={pct} color={color} className="mt-2" height={5} />

                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-hohai-50/80 px-2 py-1.5">
                  <Sparkles size={11} className="mt-[1px] shrink-0 text-hohai-500" />
                  <p className="text-[10px] leading-snug text-ink-500">{seat.aiTip}</p>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span
                    className="rounded-full px-2 py-[3px] text-[9.5px] font-medium"
                    style={{ color: meta.color, background: meta.bg }}
                  >
                    {meta.label}
                  </span>
                  <button
                    onClick={() => onCheckIn(seat.id, seat.name)}
                    disabled={checked[seat.id]}
                    className={cn(
                      'ml-auto flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold active:scale-95',
                      checked[seat.id] ? 'bg-hohai-50 text-ink-300' : 'bg-hohai-700 text-white',
                    )}
                  >
                    <DoorOpen size={11} />
                    {checked[seat.id] ? '已打卡' : '自习打卡'}
                  </button>
                  <button
                    onClick={() => openCalibrate(seat.id, seat.name, seat.total, seat.available)}
                    disabled={calibrated[seat.id]}
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold active:scale-95',
                      calibrated[seat.id] ? 'bg-[#FFF7E3] text-[#92600A]' : 'bg-[#FFF7EC] text-[#B45309]',
                    )}
                  >
                    <Sparkles size={11} />
                    {calibrated[seat.id] ? '已校准' : '校准余座 +5'}
                  </button>
                  <button
                    onClick={() => remind(seat.id, seat.name)}
                    className={cn(
                      'flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-semibold active:scale-95',
                      reminders.includes(seat.id) ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                    )}
                    aria-label={reminders.includes(seat.id) ? '取消余位提醒' : '设置余位提醒'}
                  >
                    <Bell size={11} />
                    {reminders.includes(seat.id) ? '已设提醒 ✓' : ''}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>

        <p className="mt-1.5 px-1 text-[9px] leading-relaxed text-ink-300">
          余座由 AI 摄像头每 5 分钟统计；发现偏差可点「校准余座」，每个自习点每天限 1 次，奖励 +5 浪花。
        </p>

        <Card className="mt-3 p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-800">
              <DoorOpen size={14} className="text-hohai-600" />
              空教室推荐
            </div>
            <button
              onClick={() => navigate('/timetable')}
              className="flex items-center text-[10.5px] font-medium text-hohai-500"
            >
              课表旁听
              <ChevronRight size={12} />
            </button>
          </div>
          <div className="mt-2 space-y-1.5">
            {emptyRooms.map((room) => (
              <div key={room.id} className="flex items-center gap-2 rounded-lg bg-hohai-50/70 px-2.5 py-1.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-medium text-ink-700">
                    {room.name} · {room.room}
                  </div>
                  <div className="text-[9px] font-semibold text-ok">{room.time}</div>
                </div>
                <button
                  onClick={() => {
                    if (guardGuest()) return;
                    setBorrowAttachments([]);
                    setBorrowForm((f) => ({ ...f, date: localToday(), period: room.time.replace(' 空闲', '') }));
                    setBorrowTarget({ room: `${room.name} ${room.room}`, time: room.time });
                  }}
                  disabled={!!borrowed[`${room.name} ${room.room}`]}
                  className={cn(
                    'flex shrink-0 items-center gap-0.5 rounded-md px-2 py-1 text-[9px] font-semibold active:scale-95 disabled:opacity-50',
                    borrowed[`${room.name} ${room.room}`]
                      ? 'bg-white text-ok ring-1 ring-[#A7F3D0]'
                      : 'bg-hohai-700 text-white',
                  )}
                >
                  {borrowed[`${room.name} ${room.room}`] ? (
                    <>
                      <Check size={10} />
                      已申请
                    </>
                  ) : (
                    '申请借用'
                  )}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[9px] leading-relaxed text-ink-300">
            教室空闲状态由课表推算，考试周请以实际排课与教室公告为准
          </p>
        </Card>
      </div>

      <Modal open={!!calTarget} onClose={() => setCalTarget(null)}>
        <div className="p-4">
          <div className="text-[14px] font-bold text-ink-900">校准实际余座</div>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-400">
            {calTarget?.name} · 请输入当前真实空余座位数（0 ~ {calTarget?.total}），校准成功奖励 +5 浪花。
          </p>
          <div className="mt-3 flex items-center justify-center gap-1.5">
            {[-20, -5, 5, 20].map((delta) => (
              <button
                key={delta}
                onClick={() => adjustCal(delta)}
                className="rounded-lg bg-hohai-50 px-2.5 py-1 text-[10px] font-semibold text-hohai-700 active:scale-95"
              >
                {delta > 0 ? `+${delta}` : delta}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={0}
            max={calTarget?.total ?? 0}
            value={calValue}
            onChange={(e) => setCalValue(e.target.value)}
            className="tnum mt-3 w-full rounded-xl border border-hohai-100 bg-white px-3 py-2.5 text-center text-[20px] font-black text-hohai-700 outline-none focus:border-hohai-500"
            aria-label="实际余座数"
          />
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => setCalTarget(null)}
              className="flex-1 rounded-xl bg-hohai-50 py-2 text-[11.5px] font-semibold text-ink-600 active:scale-[0.99]"
            >
              取消
            </button>
            <button
              onClick={confirmCalibrate}
              className="flex-1 rounded-xl hohai-gradient py-2 text-[11.5px] font-semibold text-white active:scale-[0.99]"
            >
              确认校准
            </button>
          </div>
        </div>
      </Modal>

      <Sheet
        open={!!borrowTarget}
        onClose={() => setBorrowTarget(null)}
        title={`申请借用 · ${borrowTarget?.room ?? ''}`}
        footer={
          <button
            onClick={submitBorrow}
            className="w-full rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.99]"
          >
            提交借用申请
          </button>
        }
      >
        <div className="space-y-2">
          <div className="rounded-xl bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-hohai-700">
            提交后推送至：学校教室借用负责人 · 教务处教室管理科 / 物业教室管理员，可在奥蓝门户「我的申请」查看审批进度。
          </div>
          <label className="block text-[9px] font-semibold text-ink-400">
            借用日期
            <input
              type="date"
              value={borrowForm.date}
              onChange={(e) => setBorrowForm((f) => ({ ...f, date: e.target.value }))}
              className={cn(inputClass, 'mt-1 h-9 px-2 text-[11px]')}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[9px] font-semibold text-ink-400">
              时段
              <input
                value={borrowForm.period}
                onChange={(e) => setBorrowForm((f) => ({ ...f, period: e.target.value }))}
                placeholder="18:30-21:30"
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[11px]')}
              />
            </label>
            <label className="block text-[9px] font-semibold text-ink-400">
              人数
              <input
                type="number"
                min={1}
                max={200}
                value={borrowForm.people}
                onChange={(e) => setBorrowForm((f) => ({ ...f, people: e.target.value }))}
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[11px]')}
              />
            </label>
          </div>
          <label className="block text-[9px] font-semibold text-ink-400">
            用途事由
            <input
              value={borrowForm.reason}
              onChange={(e) => setBorrowForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="例如：小组课程设计讨论"
              className={cn(inputClass, 'mt-1 h-9 px-2 text-[11px]')}
            />
          </label>
          <label className="block text-[9px] font-semibold text-ink-400">
            申请人联系方式
            <input
              value={borrowForm.contact}
              onChange={(e) => setBorrowForm((f) => ({ ...f, contact: e.target.value }))}
              placeholder="手机号 / 微信"
              className={cn(inputClass, 'mt-1 h-9 px-2 text-[11px]')}
            />
          </label>
          <AttachmentUploader value={borrowAttachments} onChange={setBorrowAttachments} max={12} />
        </div>
      </Sheet>
    </div>
  );
}
