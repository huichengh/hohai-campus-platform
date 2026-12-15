import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BusFront,
  CalendarDays,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  ShieldAlert,
  Timer,
  Users,
} from 'lucide-react';
import { BackHeader, Card, Segmented, Tag, inputClass } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS } from '../shared/constants';
import { amapNavUrl } from '../shared/campusGeoConfig';
import { CAMPUS_NAME, CAMPUS_SHORT, cn, localToday } from '../shared/utils';
import { getBusRoutes } from '../shared/liveData';
import {
  cancelCarpool,
  carpoolDepartureMs,
  isGuest,
  joinCarpool,
  listCarpools,
  publishCarpool,
} from '../services/dataService';
import type { CarpoolRecord } from '../services/dataService';
import { nearbyPoiDistances } from '../services/aiClient';
import type { CampusId } from '../shared/types';

const TAG_STYLE: Record<string, { color: string; bg: string }> = {
  跨校区: { color: '#004B97', bg: '#EAF3FB' },
  地铁: { color: '#0A6CA8', bg: '#E8F6FB' },
  校内: { color: '#0E9F6E', bg: '#ECFDF5' },
  高频: { color: '#0E9F6E', bg: '#ECFDF5' },
  高铁: { color: '#5B21B6', bg: '#F5F3FF' },
};

/** 目的地快填胶囊 */
const QUICK_TO = ['南京南站', '禄口机场', '西康路校区', '常州校区'];

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 默认出发时间：当前日期 + 1 小时后的整点 */
function defaultDeparture(): { date: string; time: string } {
  const next = new Date(Date.now() + 60 * 60 * 1000);
  return { date: isoDate(next), time: `${pad(next.getHours())}:00` };
}

function blankForm() {
  const { date, time } = defaultDeparture();
  return { from: '', to: '', date, time, seats: 2, note: '' };
}

/** 出发时间展示：M月D日 HH:mm */
function departureLabel(item: CarpoolRecord): string {
  const ms = carpoolDepartureMs(item);
  if (ms === null) return item.time ?? '时间待定';
  const d = new Date(ms);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function Transport() {
  const navigate = useNavigate();
  const { campusId, rev, bump, switchCampus, toast, user } = useApp();

  const [form, setForm] = useState(() => ({ ...blankForm(), from: CAMPUS_NAME[campusId] }));
  const [carpoolCampus, setCarpoolCampus] = useState<'all' | CampusId>('all');
  const fromRef = useRef<HTMLInputElement>(null);
  /* 真实时钟心跳：校巴倒计时每秒按当前时间重算，不再使用假 offset */
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000);
    const refreshTimer = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(refreshTimer);
    };
  }, []);

  /* 切换浏览校区时，出发地默认跟随常驻校区名称 */
  useEffect(() => {
    setForm((f) => ({ ...f, from: CAMPUS_NAME[campusId] }));
  }, [campusId]);

  const minuteKey = Math.floor(nowTick / 60000);
  const routes = useMemo(() => getBusRoutes(campusId), [rev, campusId, minuteKey]);
  const poiDistances = useMemo(() => nearbyPoiDistances(campusId).slice(0, 3), [campusId]);
  const carpools = useMemo(() => listCarpools(), [rev]);
  /* 默认展示三校区全部拼车单，筛选胶囊仅做轻量校区区分 */
  const visibleCarpools = carpoolCampus === 'all' ? carpools : carpools.filter((c) => c.campusId === carpoolCampus);

  /* 以真实分钟起点 + 班次间隔计算剩余秒数，随真实时钟递减 */
  const secondsOf = (nextMinutes: number) => {
    const minuteStart = Math.floor(nowTick / 60000) * 60000;
    return Math.max(0, Math.round((minuteStart + nextMinutes * 60000 - nowTick) / 1000));
  };
  const minutesOf = (nextMinutes: number) => Math.max(0, Math.round(secondsOf(nextMinutes) / 60));
  const nearest = [...routes].sort((a, b) => minutesOf(a.nextMinutes) - minutesOf(b.nextMinutes))[0];
  const nearestMinutes = nearest ? minutesOf(nearest.nextMinutes) : 0;

  const refresh = () => {
    const now = Date.now();
    setNowTick(now);
    const bus = [...routes].sort((a, b) => a.nextMinutes - b.nextMinutes)[0];
    toast(`已重读真实时间：${bus.name} 约 ${bus.nextMinutes} 分钟后发车`, 'success');
  };

  const switchTo = (next: CampusId) => {
    if (next === campusId) return;
    switchCampus(next);
  };

  const focusForm = () => {
    fromRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    fromRef.current?.focus();
  };

  const submitPublish = () => {
    if (isGuest()) {
      toast('请先到「我的」完成统一认证登录', 'error');
      navigate('/profile');
      return;
    }
    const res = publishCarpool({
      campusId,
      from: form.from,
      to: form.to,
      date: form.date,
      time: form.time,
      seats: form.seats,
      note: form.note,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setForm({ ...blankForm(), from: CAMPUS_NAME[campusId] });
      setCarpoolCampus('all');
      bump();
    }
  };

  const join = (recordId: string) => {
    const res = joinCarpool(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const cancel = (recordId: string) => {
    const res = cancelCarpool(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="校巴拼车"
        subtitle={`${CAMPUS_NAME[campusId]} · 实时倒计时`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={focusForm}
            className="flex items-center gap-1 rounded-full bg-hohai-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-hohai-700 active:scale-95"
          >
            <Plus size={12} />
            发布拼车
          </button>
        }
      />

      <div className="px-3 pt-2">
        <div className="flex items-start gap-1.5 rounded-xl bg-[#FFF7E6] px-3 py-2">
          <ShieldAlert size={13} className="mt-[1px] shrink-0 text-[#B45309]" />
          <p className="text-[10px] leading-snug text-[#92600A]">
            <b>拼车大厅</b>：三校区互通可见，自由填写出发地 / 目的地与出发时间；跨校区通勤优先官方班车（江宁 ↔ 西康路 3 元，至常州 18 元），拼车仅作补充。
          </p>
        </div>

        <Segmented<CampusId>
          className="mt-2"
          value={campusId}
          onChange={switchTo}
          options={CAMPUS_TABS.map((t) => ({ value: t.id, label: t.short }))}
        />

        <Card className="mt-2.5 overflow-hidden">
          <div className="hohai-gradient px-3.5 py-3 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-bold">
                <BusFront size={14} />
                实时发车倒计时
              </div>
              <button
                onClick={refresh}
                className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-[3px] text-[9.5px] active:scale-95"
              >
                <RefreshCw size={10} />
                刷新班次
              </button>
            </div>

            <div className="mt-2 flex items-end gap-2">
              <div className="flex items-end gap-1">
                <span className="tnum text-[34px] font-black leading-none">{nearestMinutes}</span>
                <span className="pb-1 text-[10px] text-white/85">分钟后发车</span>
              </div>
              <span className="mb-1 ml-auto max-w-[52%] truncate rounded-full bg-white/20 px-2 py-[3px] text-[9.5px]">
                {nearest?.name}
              </span>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85">
              {nearest?.from} → {nearest?.to} · 票价 {nearest?.price} · 班次间隔 {nearest?.interval} 分钟
            </p>
          </div>

          <div className="divide-y divide-hohai-50">
            {routes.map((bus) => {
              const style = TAG_STYLE[bus.tag] ?? { color: '#51677D', bg: '#F1F5F9' };
              const minutes = minutesOf(bus.nextMinutes);
              return (
                <div key={bus.id} className="flex items-center gap-2 px-3 py-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">
                    <Route size={14} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[12px] font-semibold text-ink-800">{bus.name}</span>
                      <Tag color={style.color} bg={style.bg} className="shrink-0">
                        {bus.tag}
                      </Tag>
                    </div>
                    <div className="mt-0.5 truncate text-[9.5px] text-ink-400">
                      {bus.from} → {bus.to} · 间隔 {bus.interval} 分钟
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="flex items-baseline justify-end gap-0.5">
                      <span className={cn('tnum text-[16px] font-black leading-none', minutes <= 3 ? 'text-danger' : 'text-hohai-700')}>
                        {minutes}
                      </span>
                      <span className="text-[9px] text-ink-400">分钟</span>
                    </div>
                    <div className="mt-0.5 text-[9px] font-semibold text-[#B45309]">{bus.price}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">拼车大厅</h3>
          <span className="text-[10px] text-ink-400">自由发布 · 实时占坑</span>
        </div>

        {/* 极简拼车发布表单：所见即发，无需二次弹窗 */}
        <Card className="p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[12px] font-bold text-ink-900">
              <Plus size={13} className="text-hohai-600" />
              发布拼车
            </span>
            <span className="text-[8.5px] text-ink-300">三校区互通可见</span>
          </div>

          <div className="mt-2 flex items-end gap-1.5">
            <label className="block min-w-0 flex-1 text-[9px] font-semibold text-ink-400">
              出发地
              <input
                ref={fromRef}
                value={form.from}
                onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))}
                placeholder="出发地"
                className={cn(inputClass, 'mt-1 h-9 w-full min-w-0 px-2 text-[11px]')}
              />
            </label>
            <button
              onClick={() => setForm((f) => ({ ...f, from: f.to, to: f.from }))}
              aria-label="互换出发地与目的地"
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-700 active:scale-95"
            >
              <ArrowLeftRight size={14} />
            </button>
            <label className="block min-w-0 flex-1 text-[9px] font-semibold text-ink-400">
              目的地
              <input
                value={form.to}
                onChange={(e) => setForm((f) => ({ ...f, to: e.target.value }))}
                placeholder="输入目的地，如南京南站 / 禄口机场"
                className={cn(inputClass, 'mt-1 h-9 w-full min-w-0 px-2 text-[11px]')}
              />
            </label>
          </div>

          <div className="mt-1.5 flex flex-wrap gap-1">
            {QUICK_TO.map((place) => (
              <button
                key={place}
                onClick={() => setForm((f) => ({ ...f, to: place }))}
                className={cn(
                  'rounded-full px-2 py-1 text-[9px] font-semibold active:scale-95',
                  form.to === place ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                )}
              >
                {place}
              </button>
            ))}
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block min-w-0 text-[9px] font-semibold text-ink-400">
              出发日期
              <input
                type="date"
                value={form.date}
                min={localToday()}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                className={cn(inputClass, 'mt-1 h-9 w-full min-w-0 px-2 text-[10.5px]')}
              />
            </label>
            <label className="block min-w-0 text-[9px] font-semibold text-ink-400">
              出发时间
              <input
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
                className={cn(inputClass, 'mt-1 h-9 w-full min-w-0 px-2 text-[10.5px]')}
              />
            </label>
          </div>

          <div className="mt-2 flex items-center gap-2">
            <span className="shrink-0 text-[9px] font-semibold text-ink-400">还缺人数</span>
            <div className="flex flex-1 gap-1">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  onClick={() => setForm((f) => ({ ...f, seats: n }))}
                  className={cn(
                    'flex-1 rounded-lg py-1.5 text-[10px] font-semibold active:scale-95',
                    form.seats === n ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                  )}
                >
                  {n} 人
                </button>
              ))}
            </div>
          </div>

          <input
            value={form.note}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            placeholder="备注（选填）：可带行李箱 / AA 车费"
            maxLength={40}
            className={cn(inputClass, 'mt-2 h-9 w-full px-2 text-[10.5px]')}
          />

          <button
            onClick={submitPublish}
            className="mt-2 w-full rounded-xl hohai-gradient py-2.5 text-[11.5px] font-semibold text-white active:scale-[0.99]"
          >
            发布拼车
          </button>
        </Card>

        <div className="mb-2 mt-3 flex items-end justify-between px-1">
          <h3 className="text-[13.5px] font-bold leading-tight text-ink-900">实时拼车单</h3>
          <span className="text-[10px] text-ink-400">{visibleCarpools.length} 条 · 三校区互通</span>
        </div>

        {/* 三校区轻量筛选：默认全部，不增加视觉负担 */}
        <div className="mb-2 flex gap-1.5 overflow-x-auto hide-scrollbar">
          {([{ key: 'all', label: '全部三校' }, ...CAMPUS_TABS.map((t) => ({ key: t.id, label: CAMPUS_SHORT[t.id] }))] as const).map(
            (item) => (
              <button
                key={item.key}
                onClick={() => setCarpoolCampus(item.key as 'all' | CampusId)}
                className={cn(
                  'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold active:scale-95',
                  carpoolCampus === item.key ? 'bg-hohai-700 text-white' : 'bg-white text-ink-500 shadow-sm',
                )}
              >
                {item.label}
              </button>
            ),
          )}
        </div>

        {visibleCarpools.length === 0 ? (
          <Card className="flex flex-col items-center justify-center px-4 py-6 text-center">
            <Users size={22} className="text-hohai-300" />
            <div className="mt-1.5 text-[12px] font-semibold text-ink-600">
              {carpoolCampus === 'all' ? '三校区暂无拼车信息' : `${CAMPUS_SHORT[carpoolCampus]}暂无拼车信息`}
            </div>
            <div className="mt-0.5 text-[10px] text-ink-400">在上方填写出发地与目的地，发布第一条拼车</div>
            {carpoolCampus !== 'all' ? (
              <button
                onClick={() => setCarpoolCampus('all')}
                className="mt-2.5 rounded-lg bg-hohai-50 px-3 py-1.5 text-[11px] font-semibold text-hohai-700 active:scale-95"
              >
                看全部三校
              </button>
            ) : (
              <button
                onClick={focusForm}
                className="mt-2.5 flex items-center gap-1 rounded-lg bg-hohai-50 px-3 py-1.5 text-[11px] font-semibold text-hohai-700 active:scale-95"
              >
                <Plus size={12} />
                去发布
              </button>
            )}
          </Card>
        ) : (
          <div className="space-y-2">
            {visibleCarpools.map((item) => {
              const ms = carpoolDepartureMs(item);
              const departed = ms !== null && ms < nowTick;
              const left = Math.max(0, item.seats);
              const full = left <= 0;
              const joined = (item.occupants ?? []).includes(user.id);
              const mine = item.publisherId === user.id;
              const routeLabel = item.from && item.to ? `${item.from} → ${item.to}` : item.route ?? '拼车';
              return (
                <Card key={item.recordId} className="p-3">
                  <div className="flex items-start gap-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
                      <Route size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-ink-800">{routeLabel}</span>
                        <span className="shrink-0 rounded bg-hohai-50 px-1 text-[7.5px] font-semibold text-hohai-600">
                          {CAMPUS_SHORT[item.campusId]}
                        </span>
                        <Tag
                          color={departed ? '#51677D' : full ? '#B45309' : '#0E9F6E'}
                          bg={departed ? '#F1F5F9' : full ? '#FFF7E6' : '#ECFDF5'}
                          className="shrink-0"
                        >
                          {departed ? '已发车' : full ? '已满员' : `差 ${left} 人`}
                        </Tag>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[9.5px] text-ink-500">
                        <span className="flex items-center gap-0.5">
                          <CalendarDays size={9} className="text-hohai-400" />
                          {departureLabel(item)}
                        </span>
                        <span className="flex items-center gap-0.5">
                          <Users size={9} className="text-hohai-400" />
                          {full ? '已满员' : `还差 ${left} 人`}
                        </span>
                        <span className="truncate text-ink-400">发布人 {item.publisherName}</span>
                      </div>
                      {item.note && (
                        <div className="mt-1 truncate text-[9px] text-ink-400">备注：{item.note}</div>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 flex gap-1.5">
                    {mine ? (
                      <button
                        onClick={() => cancel(item.recordId)}
                        className="w-full rounded-lg bg-[#FFF1F2] py-1.5 text-[10px] font-semibold text-[#BE123C] active:scale-[0.99]"
                      >
                        取消发布
                      </button>
                    ) : (
                      <button
                        onClick={() => join(item.recordId)}
                        disabled={full || joined || departed}
                        className={cn(
                          'w-full rounded-lg py-1.5 text-[10px] font-semibold active:scale-[0.99] disabled:opacity-60',
                          departed || full
                            ? 'bg-[#F1F5F9] text-ink-300'
                            : joined
                              ? 'bg-hohai-50 text-ink-300'
                              : 'bg-hohai-700 text-white',
                        )}
                      >
                        {departed ? '已发车 · 不可占坑' : full ? '已满员' : joined ? '已占坑' : `加入拼车 · 差 ${left} 人`}
                      </button>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">接驳与周边距离</h3>
          <span className="text-[10px] text-ink-400">点击唤起高德导航</span>
        </div>

        <div className="space-y-2">
          {poiDistances.map((poi) => (
            <Card
              key={poi.id}
              className="flex items-center gap-2.5 px-3 py-2.5"
              onClick={() => window.open(amapNavUrl(poi.name, poi), '_blank', 'noopener,noreferrer')}
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">
                <MapPin size={14} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12px] font-medium text-ink-800">{poi.name}</div>
                <div className="mt-0.5 truncate text-[9.5px] text-ink-400">
                  {poi.address} · 步行 {poi.walk} 分钟
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1 text-[11px] font-bold text-hohai-700">
                <Timer size={11} />
                {poi.text}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
