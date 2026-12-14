import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  Bot,
  ChevronRight,
  Clock,
  DoorOpen,
  MapPin,
  Minus,
  Sparkles,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { BackHeader, Card, ProgressBar, Segmented, Tag } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS } from '../shared/constants';
import { CAMPUS_GEO } from '../shared/campusGeoConfig';
import { CAMPUS_NAME, cn } from '../shared/utils';
import { getLibrarySeats } from '../shared/liveData';
import { calibrateStudySeats, checkInStudy } from '../services/dataService';
import type { CampusId } from '../shared/types';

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

export function StudySeats() {
  const navigate = useNavigate();
  const { campusId, rev, switchCampus, bump, toast } = useApp();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [calibrated, setCalibrated] = useState<Record<string, boolean>>({});

  const seats = useMemo(() => getLibrarySeats(campusId), [rev, campusId]);
  const emptyRooms = useMemo(() => {
    const teaching = CAMPUS_GEO[campusId].landmarks.filter((l) => l.category === 'teaching');
    const picked = teaching.slice(0, 2);
    return picked.map((l, idx) => ({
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

  const remind = (name: string) => {
    toast(`已为「${name}」设置余位提醒，空位回升时会通知你`, 'success');
  };

  const onCheckIn = (id: string, name: string) => {
    const res = checkInStudy({ campusId, spotId: id, spotName: name });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setChecked((m) => ({ ...m, [id]: true }));
      bump();
    }
  };

  const onCalibrate = (id: string, name: string) => {
    const res = calibrateStudySeats({ campusId, spotId: id, spotName: name });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setCalibrated((m) => ({ ...m, [id]: true }));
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

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">各馆实时余位</h3>
          <span className="text-[10px] text-ink-400">每 5 分钟 AI 刷新</span>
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
                    onClick={() => onCalibrate(seat.id, seat.name)}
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
                    onClick={() => remind(seat.name)}
                    className="flex items-center gap-1 rounded-lg bg-hohai-50 px-2 py-1.5 text-[10px] font-semibold text-hohai-700 active:scale-95"
                    aria-label="设置余位提醒"
                  >
                    <Bell size={11} />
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
              <div key={room.id} className="flex items-center justify-between rounded-lg bg-hohai-50/70 px-2.5 py-1.5">
                <span className="min-w-0 truncate text-[11px] font-medium text-ink-700">
                  {room.name} · {room.room}
                </span>
                <span className="shrink-0 text-[9.5px] font-semibold text-ok">{room.time}</span>
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[9px] leading-relaxed text-ink-300">
            教室空闲状态由课表推算，考试周请以实际排课与教室公告为准
          </p>
        </Card>

        <button
          onClick={() => navigate('/campus-map')}
          className={cn(
            'mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl py-3',
            'hohai-gradient text-[13px] font-semibold text-white shadow-soft active:scale-[0.99]',
          )}
        >
          <MapPin size={15} />
          去互动地图占座
        </button>
        <p className="mt-1.5 text-center text-[9px] text-ink-300">
          地图内可点亮三校区文化印章，集齐 4 枚解锁「三校区行走者」
        </p>
      </div>
    </div>
  );
}
