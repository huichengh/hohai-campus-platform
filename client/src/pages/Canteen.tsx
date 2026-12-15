import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  Bot,
  ChefHat,
  Flame,
  HeartHandshake,
  Radio,
  Snowflake,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Utensils,
  Waves,
  Zap,
} from 'lucide-react';
import { BackHeader, Card, ProgressBar, Sheet, Tag, PrimaryButton } from '../components/ui';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../store/AppProvider';
import { CAMPUS_NAME, cn, formatRelative, isToday } from '../shared/utils';
import { CROWDING_META } from '../shared/constants';
import {
  getTodayPoints,
  listCanteens,
  listDishes,
  pushDish,
  recommendDish,
  reportCrowding,
} from '../services/dataService';

type ReportTarget = { canteenId: string; name: string } | null;

export function Canteen() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const focusId = params.get('canteen');
  const { campusId, rev, bump, role, toast, showAchievement, setAiOpen, switchRole } = useApp();
  const [target, setTarget] = useState<ReportTarget>(null);

  const canteens = useMemo(() => listCanteens(campusId), [campusId, rev]);
  const dishes = useMemo(() => listDishes(campusId), [campusId, rev]);
  const points = getTodayPoints();

  const totalSeats = canteens.reduce((s, c) => s + c.aiSeats, 0);
  const busiest = [...canteens].sort((a, b) => a.aiSeats - b.aiSeats)[0];
  const best = [...canteens].sort((a, b) => b.aiSeats - a.aiSeats)[0];

  const redList = [...dishes]
    .sort((a, b) => Number(Boolean(b.pushedAt)) - Number(Boolean(a.pushedAt)) || b.heat - a.heat)
    .slice(0, 3);
  const pushedTop = redList.find((d) => d.pushedAt && isToday(d.pushedAt));
  const blackList = dishes.filter((d) => d.status === 'low' || d.status === 'soldout').slice(0, 3);

  const submitReport = (level: 'free' | 'medium' | 'busy') => {
    if (!target) return;
    const res = reportCrowding(target.canteenId, level);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.achievement) {
      showAchievement(res.achievement);
      bump();
      setTarget(null);
      return;
    }
    if (res.ok) bump();
    setTarget(null);
  };

  const staffPush = (dishId: string) => {
    const res = pushDish(dishId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <div className="pb-6">
      <BackHeader title="智慧干饭" subtitle={`${CAMPUS_NAME[campusId]} · AI 摄像头实时客位分析`} onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        <div className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FFF3E0] to-[#FFE9D2] px-3 py-2">
          <Zap size={13} className="shrink-0 text-[#C2410C]" />
          <p className="text-[10px] leading-snug text-[#9A3412]">
            河海「春雨计划」· 三校区清晨 6:30 <b>1 分钱爱心早餐</b> 温暖上线
          </p>
        </div>

        <Card className="mt-2.5 flex items-center gap-2.5 border-hohai-100 bg-gradient-to-r from-[#EAF6FC] to-white p-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-700/10 text-hohai-700">
            <Waves size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-hohai-800">河海不择细流 · 众包实时客流</div>
            <p className="mt-0.5 text-[9px] leading-snug text-ink-400">人人上报一处拥挤，人人少排十分钟 · 上报 +5 浪花</p>
          </div>
          <button
            onClick={() => {
              const first = canteens[0];
              if (!first) {
                toast('当前校区暂无食堂数据', 'error');
                return;
              }
              setTarget({ canteenId: first.id, name: first.name });
            }}
            className="shrink-0 rounded-lg bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95"
          >
            去上报
          </button>
        </Card>

        <Card className="mt-2.5 overflow-hidden">
          <div className="hohai-gradient px-3.5 py-3 text-white">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-bold">
                <Bot size={14} />
                AI 摄像头实时客位分析
              </div>
              <span className="rounded-full bg-white/18 px-2 py-[2px] text-[9px]">实时 · {canteens.length} 个食堂</span>
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-white/85">
              当前 {canteens.length} 个食堂共 <b className="text-white">{totalSeats}</b> 个预估余座。
              「{busiest?.name}」最拥挤，建议错峰或前往「{best?.name}」（约 {best?.aiSeats} 座）。
              今日你已获 {points} 浪花，上报拥挤度 +5。
            </p>
          </div>
          <div className="flex items-center gap-2 px-3 py-2.5">
            <button
              onClick={() => {
                const pick = recommendDish(campusId);
                setAiOpen(true);
                if (pick) toast(`AI 推荐「${pick.name}」，已为你打开百事通`, 'success');
              }}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-hohai-50 py-2 text-[11px] font-semibold text-hohai-700 active:scale-[0.98]"
            >
              <Sparkles size={12} />
              AI 帮选餐
            </button>
            <button
              onClick={() => navigate('/canteen/self-select')}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FFF7EC] py-2 text-[11px] font-semibold text-[#B45309] active:scale-[0.98]"
            >
              <Utensils size={12} />
              查看自选菜牌
            </button>
          </div>
        </Card>

        {role !== 'staff' && (
          <button
            onClick={() => {
              switchRole('staff');
              toast('已切换为后勤服务端 · 后勤王师傅，可推送热菜并定向通知订阅同学', 'success');
            }}
            className="mt-2 flex w-full items-center justify-between rounded-xl border border-dashed border-[#FDE68A] bg-[#FFFBEB] px-3 py-2 text-[10.5px] font-semibold text-[#92400E] active:scale-[0.99]"
          >
            <span className="flex items-center gap-1">
              <ChefHat size={12} />
              切换：后勤服务端
            </span>
            <span>推热菜 · 后勤王师傅 →</span>
          </button>
        )}

        {role === 'staff' && (
          <Card className="mt-3 border-[#FDE68A] bg-[#FFFBEB] p-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-[#92400E]">
                <ChefHat size={14} />
                后勤王师傅 · 推热工作台
              </div>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => navigate('/staff-workbench')}
                  className="rounded-md bg-[#F59E0B] px-2 py-1 text-[9px] font-semibold text-white"
                >
                  完整工作台
                </button>
                <button
                  onClick={() => {
                    switchRole('student');
                    toast('已切回学生端 · 海宝同学', 'success');
                  }}
                  className="rounded-md bg-white px-2 py-1 text-[9px] font-semibold text-[#92400E]"
                >
                  切回学生端
                </button>
              </div>
            </div>
            <p className="mt-1 text-[9.5px] leading-relaxed text-[#A16207]">
              点击「推送热菜」会置顶推荐该菜品，并定向通知所有订阅本命菜的同学（含海宝），切回学生端铃铛红点实时 +1。
            </p>
            <div className="mt-2 space-y-1.5">
              {dishes
                .filter((d) => d.campusId === campusId)
                .slice(0, 3)
                .map((d) => (
                  <div key={d.id} className="flex items-center gap-2 rounded-lg bg-white px-2 py-1.5">
                    <span className="min-w-0 flex-1 truncate text-[10.5px] text-ink-700">{d.name}</span>
                    <button
                      onClick={() => staffPush(d.id)}
                      className="rounded-md bg-[#F59E0B] px-2 py-1 text-[9px] font-bold text-white active:scale-95"
                    >
                      推送热菜
                    </button>
                  </div>
                ))}
            </div>
          </Card>
        )}

        <div className="mb-2 mt-4 flex items-center justify-between px-1">
          <h3 className="text-[14px] font-bold text-ink-900">本校区食堂</h3>
          <span className="flex items-center gap-1 text-[9px] text-ink-400">
            <Radio size={10} className="text-ok" />
            拥挤度来自同学实时上报
          </span>
        </div>

        <div className="space-y-2.5">
          {canteens.map((c) => {
            const meta = CROWDING_META[c.crowding];
            const ratio = Math.round((c.aiSeats / c.totalSeats) * 100);
            return (
              <Card key={c.id} className={cn('overflow-hidden', focusId === c.id && 'ring-2 ring-hohai-300')}>
                <div className="flex gap-2.5 p-2.5">
                  <SafeImage src={c.image} alt={c.name} kind="food" className="h-[74px] w-[88px] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <div className="min-w-0">
                        <div className="truncate text-[13px] font-bold text-ink-900">{c.name}</div>
                        <div className="mt-0.5 truncate text-[9px] text-ink-400">{c.subtitle}</div>
                      </div>
                      <Tag color={meta.color} bg={meta.bg} dot={meta.dot}>{meta.label}</Tag>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1">
                        <ProgressBar value={ratio} color={meta.dot} height={5} />
                      </div>
                      <span className="tnum shrink-0 text-[9px] text-ink-400">
                        余座 <b className="text-ink-700">{c.aiSeats}</b>/{c.totalSeats}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[8.5px] text-ink-300">更新于 {formatRelative(c.updatedAt)}</span>
                      <button
                        onClick={() => setTarget({ canteenId: c.id, name: c.name })}
                        className="rounded-md bg-hohai-50 px-2 py-[3px] text-[9px] font-semibold text-hohai-700 active:scale-95"
                      >
                        上报拥挤度 +5
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <div className="mb-2 mt-4 flex items-center justify-between px-1">
          <h3 className="text-[14px] font-bold text-ink-900">今日红黑榜</h3>
          <span className="text-[9px] text-ink-400">基于热度与余量</span>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <Card className="p-2.5">
            <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-[#BE123C]">
              <Flame size={12} /> 红榜 · 人气
            </div>
            {pushedTop && (
              <div className="mb-1 truncate rounded bg-[#FFF7ED] px-1.5 py-0.5 text-[7.5px] font-semibold text-[#B45309]">
                准点直报 · 热菜推荐：{pushedTop.name}
              </div>
            )}
            {redList.map((d, i) => (
              <div key={d.id} className="flex items-center gap-1.5 py-1">
                <span className="flex h-4 w-4 items-center justify-center rounded bg-[#FFF1F2] text-[8px] font-black text-danger">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-[10px] text-ink-700">{d.name}</span>
                <span className="flex items-center gap-0.5 text-[8.5px] text-danger"><TrendingUp size={9} />{d.heat}</span>
              </div>
            ))}
          </Card>
          <Card className="p-2.5">
            <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold text-ink-500">
              <TrendingDown size={12} /> 黑榜 · 余量
            </div>
            {blackList.length === 0 ? (
              <div className="py-3 text-center text-[9px] text-ink-300">今日供应充足</div>
            ) : (
              blackList.map((d) => (
                <div key={d.id} className="flex items-center gap-1.5 py-1">
                  <Snowflake size={9} className="text-hohai-400" />
                  <span className="min-w-0 flex-1 truncate text-[10px] text-ink-600">{d.name}</span>
                  <span className="text-[8.5px] text-ink-400">{d.status === 'soldout' ? '售罄' : '告急'}</span>
                </div>
              ))
            )}
          </Card>
        </div>

        <Card className="mt-3 flex items-center gap-2.5 bg-gradient-to-r from-[#F3F8FC] to-white p-3">
          <HeartHandshake size={18} className="shrink-0 text-hohai-600" />
          <div className="min-w-0 flex-1 text-[9.5px] leading-relaxed text-ink-500">
            每一次拥挤度上报都在帮同学省下排队时间；连续上报还能解锁「干饭避坑救星」省时成就。
          </div>
          <ArrowRight size={14} className="shrink-0 text-ink-300" />
        </Card>
      </div>

      <Sheet open={!!target} onClose={() => setTarget(null)} title={`上报「${target?.name ?? ''}」拥挤度`}>
        <p className="mb-2 text-[10.5px] text-ink-400">
          同一食堂 10 分钟内仅可上报一次，成功 +5 浪花（每日上限 50 分）。请按现场真实情况选择。
        </p>
        <div className="space-y-2">
          {(['free', 'medium', 'busy'] as const).map((level) => {
            const meta = CROWDING_META[level];
            return (
              <button
                key={level}
                onClick={() => submitReport(level)}
                className="flex w-full items-center gap-3 rounded-xl border border-hohai-100 px-3 py-3 text-left active:bg-hohai-50"
              >
                <span className="h-8 w-8 shrink-0 rounded-full" style={{ background: meta.bg }}>
                  <span className="mx-auto mt-3 block h-2.5 w-2.5 rounded-full" style={{ background: meta.dot }} />
                </span>
                <div className="flex-1">
                  <div className="text-[12.5px] font-semibold text-ink-800">{meta.label}</div>
                  <div className="text-[9.5px] text-ink-400">{meta.tip}</div>
                </div>
                <AlarmClock size={13} className="text-ink-300" />
              </button>
            );
          })}
        </div>
        <PrimaryButton className="mt-3 w-full" variant="soft" onClick={() => setTarget(null)}>
          取消
        </PrimaryButton>
      </Sheet>
    </div>
  );
}
