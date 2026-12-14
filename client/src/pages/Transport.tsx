import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BusFront,
  Clock,
  Contact,
  MapPin,
  Plus,
  RefreshCw,
  Route,
  ShieldAlert,
  Timer,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  Field,
  PrimaryButton,
  Segmented,
  Sheet,
  Tag,
  inputClass,
} from '../components/ui';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS } from '../shared/constants';
import { amapNavUrl } from '../shared/campusGeoConfig';
import { CAMPUS_NAME, cn } from '../shared/utils';
import { getBusRoutes } from '../shared/liveData';
import { addRecord, getRawDb, getRecordPayloads, joinCarpool } from '../services/dataService';
import { nearbyPoiDistances } from '../services/aiClient';
import type { CampusId } from '../shared/types';

interface CarpoolItem {
  route: string;
  time: string;
  seats: number;
  price: number;
  contact: string;
  recordId: string;
  occupants?: string[];
  campusId?: CampusId;
}

const HALLS = [
  { key: 'njh', label: '南京南站', keyword: '南京南站', from: '江宁 → 南京南站' },
  { key: 'lkou', label: '禄口机场', keyword: '禄口机场', from: '江宁 → 禄口机场' },
  { key: 'cz', label: '常州校区', keyword: '常州', from: '江宁 → 常州校区' },
];

const TAG_STYLE: Record<string, { color: string; bg: string }> = {
  跨校区: { color: '#004B97', bg: '#EAF3FB' },
  地铁: { color: '#0A6CA8', bg: '#E8F6FB' },
  校内: { color: '#0E9F6E', bg: '#ECFDF5' },
  高频: { color: '#0E9F6E', bg: '#ECFDF5' },
  高铁: { color: '#5B21B6', bg: '#F5F3FF' },
};

const emptyForm = { route: '', time: '', seats: '3', price: '15', contact: '' };

export function Transport() {
  const navigate = useNavigate();
  const { campusId, rev, bump, switchCampus, toast, user } = useApp();

  const [offset, setOffset] = useState(0);
  const [publishOpen, setPublishOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [hall, setHall] = useState('njh');

  const routes = useMemo(() => getBusRoutes(campusId), [rev, campusId]);
  const poiDistances = useMemo(() => nearbyPoiDistances(campusId).slice(0, 3), [campusId]);

  const allCarpools = useMemo(() => {
    const all = getRecordPayloads<CarpoolItem>('carpool');
    const campusOf = new Map(getRawDb().records.map((r) => [r.id, r.campusId] as [string, CampusId | undefined]));
    return all.map((c) => ({ ...c, campusId: campusOf.get(c.recordId) }));
  }, [rev]);
  const carpools = allCarpools.filter((c) => c.campusId === campusId);
  const hallMeta = HALLS.find((h) => h.key === hall) ?? HALLS[0];
  const hallCarpools = allCarpools.filter((c) => (c.route ?? '').includes(hallMeta.keyword));

  const minutesOf = (nextMinutes: number) => Math.max(1, nextMinutes - offset);
  const nearest = [...routes].sort((a, b) => minutesOf(a.nextMinutes) - minutesOf(b.nextMinutes))[0];
  const nearestMinutes = nearest ? minutesOf(nearest.nextMinutes) : 0;

  const refresh = () => {
    const next = offset >= 8 ? 0 : offset + 1;
    setOffset(next);
    const bus = [...routes].sort(
      (a, b) => Math.max(1, a.nextMinutes - next) - Math.max(1, b.nextMinutes - next),
    )[0];
    toast(
      `实时班次已刷新：${bus.name} 约 ${Math.max(1, bus.nextMinutes - next)} 分钟后发车`,
      'success',
    );
  };

  const switchTo = (next: CampusId) => {
    if (next === campusId) return;
    setOffset(0);
    switchCampus(next);
  };

  const openPublish = (prefill?: string) => {
    setForm({ ...emptyForm, route: prefill ?? '' });
    setPublishOpen(true);
  };

  const join = (recordId: string) => {
    const res = joinCarpool(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const submitPublish = () => {
    if (!form.route.trim()) {
      toast('请填写拼车路线', 'error');
      return;
    }
    if (!form.contact.trim()) {
      toast('请填写联系方式，方便同学联系你', 'error');
      return;
    }
    addRecord(
      'carpool',
      {
        route: form.route.trim(),
        time: form.time.trim() || '今天 18:00',
        seats: Math.max(1, Number(form.seats) || 1),
        price: Math.max(0, Number(form.price) || 0),
        contact: form.contact.trim(),
      },
      campusId,
    );
    toast(`拼车已发布到${CAMPUS_NAME[campusId]}，仅本校区同学可见`, 'success');
    bump();
    setPublishOpen(false);
    setForm(emptyForm);
  };

  const contactOwner = (contact: string) => {
    try {
      const writing = navigator.clipboard?.writeText(contact);
      if (writing) void writing.catch(() => undefined);
    } catch {
      /* 剪贴板不可用时仅提示 */
    }
    toast(`车主联系方式：${contact}（已尝试复制）`, 'success');
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="校巴拼车"
        subtitle={`${CAMPUS_NAME[campusId]} · 实时倒计时`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={() => openPublish()}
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
            <b>拼车大厅</b>：按目的地聚合南京南站 / 禄口机场 / 常州校区；跨校区通勤优先官方班车（江宁 ↔ 西康路 3 元，至常州 18 元），拼车仅作补充。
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
          <span className="text-[10px] text-ink-400">按目的地聚合 · 可发单可占坑</span>
        </div>

        <div className="flex gap-1.5">
          {HALLS.map((h) => (
            <button
              key={h.key}
              onClick={() => setHall(h.key)}
              className={cn(
                'flex-1 rounded-full px-2 py-1.5 text-[10.5px] font-semibold transition',
                hall === h.key ? 'bg-hohai-700 text-white shadow-sm' : 'bg-white text-ink-500 shadow-sm',
              )}
            >
              {h.label}
            </button>
          ))}
        </div>

        <Card className="mt-2 divide-y divide-hohai-50">
          {hallCarpools.length === 0 ? (
            <div className="px-3 py-5 text-center">
              <div className="text-[11px] font-semibold text-ink-500">{hallMeta.label}大厅暂无拼车</div>
              <div className="mt-0.5 text-[9.5px] text-ink-400">发一条，同路的同学会看到你</div>
              <button
                onClick={() => openPublish(hallMeta.from)}
                className="mt-2 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[10px] font-semibold text-hohai-700 active:scale-95"
              >
                在这里发单
              </button>
            </div>
          ) : (
            <>
              {hallCarpools.map((item) => {
                const full = item.seats <= 0;
                const joined = (item.occupants ?? []).includes(user?.id ?? '');
                return (
                  <div key={item.recordId} className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="min-w-0 flex-1 truncate text-[11.5px] font-semibold text-ink-800">{item.route}</span>
                      <Tag color="#004B97" bg="#EAF3FB">{item.campusId ? CAMPUS_NAME[item.campusId] : hallMeta.label}</Tag>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[9.5px] text-ink-500">
                      <span className="flex items-center gap-0.5"><Clock size={9} />{item.time}</span>
                      <span className="flex items-center gap-0.5"><Users size={9} />余 {Math.max(0, item.seats)} 座</span>
                      <span className="flex items-center gap-0.5"><Wallet size={9} />¥{item.price}/人</span>
                      <span className="truncate text-ink-400">{item.contact}</span>
                    </div>
                    <button
                      onClick={() => join(item.recordId)}
                      disabled={full || joined}
                      className={cn(
                        'mt-1.5 w-full rounded-lg py-1.5 text-[10px] font-semibold active:scale-[0.99] disabled:opacity-60',
                        joined ? 'bg-hohai-50 text-ink-300' : full ? 'bg-[#F1F5F9] text-ink-300' : 'bg-hohai-700 text-white',
                      )}
                    >
                      {joined ? '已占坑' : full ? '已满座' : '我要占坑'}
                    </button>
                  </div>
                );
              })}
              <button
                onClick={() => openPublish(hallMeta.from)}
                className="flex w-full items-center justify-center gap-1 px-3 py-2 text-[10px] font-semibold text-hohai-700 active:scale-[0.99]"
              >
                <Plus size={11} />
                在{hallMeta.label}大厅发单
              </button>
            </>
          )}
        </Card>

        <div className="mb-2 mt-3.5 flex items-end justify-between px-1">
          <h3 className="text-[15px] font-bold leading-tight text-ink-900">本校区拼车</h3>
          <span className="text-[10px] text-ink-400">{carpools.length} 条同行信息</span>
        </div>

        {carpools.length === 0 ? (
          <Card className="flex flex-col items-center justify-center px-4 py-6 text-center">
            <Users size={22} className="text-hohai-300" />
            <div className="mt-1.5 text-[12px] font-semibold text-ink-600">本校区暂无拼车信息</div>
            <div className="mt-0.5 text-[10px] text-ink-400">发布一条，让同路的同学看到你</div>
            <button
              onClick={() => openPublish()}
              className="mt-2.5 flex items-center gap-1 rounded-lg bg-hohai-50 px-3 py-1.5 text-[11px] font-semibold text-hohai-700 active:scale-95"
            >
              <Plus size={12} />
              发布拼车
            </button>
          </Card>
        ) : (
          <div className="space-y-2">
            {carpools.map((item) => (
              <Card key={item.recordId} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
                        <Route size={13} />
                      </span>
                      <span className="truncate text-[12.5px] font-semibold text-ink-800">{item.route}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-ink-500">
                      <span className="flex items-center gap-0.5">
                        <Clock size={10} className="text-hohai-400" />
                        {item.time}
                      </span>
                      <span className="flex items-center gap-0.5">
                        <Users size={10} className="text-hohai-400" />
                        余 {item.seats} 座
                      </span>
                      <span className="flex items-center gap-0.5">
                        <Wallet size={10} className="text-hohai-400" />¥{item.price}/人
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => contactOwner(item.contact)}
                    className="flex shrink-0 items-center gap-1 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-hohai-700 active:scale-95"
                  >
                    <Contact size={11} />
                    联系车主
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1 rounded-lg bg-hohai-50/70 px-2 py-1.5 text-[9.5px] text-ink-400">
                  <Contact size={10} className="shrink-0 text-hohai-400" />
                  <span className="truncate">{item.contact}</span>
                </div>
              </Card>
            ))}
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

      <Sheet
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title="发布拼车"
        footer={
          <PrimaryButton className="w-full" onClick={submitPublish}>
            发布到{CAMPUS_NAME[campusId]}
          </PrimaryButton>
        }
      >
        <div className="space-y-3">
          <Field label="拼车路线" hint="必填">
            <input
              className={inputClass}
              placeholder="如：江宁 → 南京南站"
              value={form.route}
              onChange={(e) => setForm((f) => ({ ...f, route: e.target.value }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="出发时间">
              <input
                className={inputClass}
                placeholder="今天 17:30"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
              />
            </Field>
            <Field label="座位数">
              <input
                className={inputClass}
                type="number"
                min={1}
                max={7}
                value={form.seats}
                onChange={(e) => setForm((f) => ({ ...f, seats: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="人均价格（元）">
            <input
              className={inputClass}
              type="number"
              min={0}
              value={form.price}
              onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
            />
          </Field>
          <Field label="联系方式" hint="必填">
            <input
              className={inputClass}
              placeholder="微信 / 手机号"
              value={form.contact}
              onChange={(e) => setForm((f) => ({ ...f, contact: e.target.value }))}
            />
          </Field>
          <p className="rounded-lg bg-[#FFF7E6] px-2.5 py-2 text-[9.5px] leading-relaxed text-[#92600A]">
            拼车信息仅对{CAMPUS_NAME[campusId]}同学可见，严禁跨校区撮合；请勿填写与出行无关的个人信息。
          </p>
        </div>
      </Sheet>
    </div>
  );
}
