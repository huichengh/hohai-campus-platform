import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Bike,
  Bookmark,
  BusFront,
  CalendarClock,
  ChevronRight,
  Flame,
  Heart,
  Library,
  MapPin,
  Sparkles,
  ThumbsUp,
  UtensilsCrossed,
  Dices,
} from 'lucide-react';
import { TopBar } from '../components/TopBar';
import { DailyBriefPill } from '../components/DailyBrief';
import { AppIcon } from '../components/AppIcon';
import { SafeImage } from '../components/SafeImage';
import { Segmented, Tag } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { HOME_GRID, CROWDING_META, DISH_STATUS_META } from '../shared/constants';
import { CAMPUS_NAME, formatRelative, cn } from '../shared/utils';
import { getBikeCounts, getBusRoutes, getLibrarySeats } from '../shared/liveData';
import {
  getPoints,
  listCanteens,
  listCareer,
  listDishes,
  listErrands,
  listMarketItems,
  listPosts,
  listProposals,
  recommendDish,
} from '../services/dataService';
import type { DailyDish, ProposalAndRepair } from '../shared/types';
import { APP_VERSION } from '../shared/version';

type FeedTab = 'all' | 'dishes' | 'treehole' | 'proposal';

function daysToExam(): number {
  const now = new Date();
  let exam = new Date(now.getFullYear(), 11, 19);
  if (exam.getTime() < now.getTime()) exam = new Date(now.getFullYear() + 1, 11, 19);
  return Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / 86400000));
}

export function Home() {
  const navigate = useNavigate();
  const { campusId, rev, toast } = useApp();
  const [feedTab, setFeedTab] = useState<FeedTab>('all');
  const [blind, setBlind] = useState<DailyDish | null>(null);
  const [liked, setLiked] = useState<Record<string, boolean>>({});

  const canteens = useMemo(() => listCanteens(campusId), [campusId, rev]);
  const dishes = useMemo(() => listDishes(campusId), [campusId, rev]);
  const posts = useMemo(() => listPosts({ scope: 'all' }), [rev]);
  const proposals = useMemo(() => listProposals(campusId), [campusId, rev]);
  const careers = useMemo(() => listCareer(), [rev]);
  const errands = useMemo(() => listErrands(campusId), [campusId, rev]);
  const secondhand = useMemo(() => listMarketItems(campusId, 'secondhand'), [campusId, rev]);
  const seats = useMemo(() => getLibrarySeats(campusId), [campusId]);
  const bikes = useMemo(() => getBikeCounts(campusId), [campusId]);
  const buses = useMemo(() => getBusRoutes(campusId), [campusId]);

  const seatTotal = seats.reduce((s, x) => s + x.available, 0);
  const openErrands = errands.filter((e) => e.status === 'open');
  const nextBus = buses[0];
  const todayTalk = careers.find((c) => c.type === 'talk');
  const points = getPoints();
  const selectedDish = blind ?? dishes[0];

  const feedPosts = feedTab === 'treehole' ? posts.filter((p) => p.kind === 'treehole') : posts;

  const toggleLike = (id: string) => {
    setLiked((prev) => ({ ...prev, [id]: !prev[id] }));
    toast('已记录你的共鸣', 'success');
  };

  return (
    <div className="relative pb-5">
      <TopBar />

      <div className="relative z-10 px-3 pt-1.5">
        <DailyBriefPill />
      </div>

      <div className="relative z-10 mt-1 px-3">
        <div className="rounded-3xl bg-white px-1.5 py-3 shadow-card">
          <div className="grid grid-cols-4 gap-y-3.5">
            {HOME_GRID.map((item) => (
              <button
                key={item.key}
                onClick={() => navigate(item.route)}
                className="flex flex-col items-center gap-1 active:scale-95"
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-[13px]"
                  style={{ background: `${item.tone}14`, color: item.tone }}
                >
                  <AppIcon name={item.icon} size={19} />
                </span>
                <span className="text-[11px] font-semibold leading-none text-ink-800">{item.label}</span>
                <span className="text-[8.5px] leading-none text-ink-300">{item.desc}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 第 3 层：2×2 实时 Bento */}
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <button
            onClick={() => navigate('/canteen')}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFF7EC] to-white p-3 text-left shadow-soft active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-ink-800">智慧干饭</span>
              <span className="flex items-center gap-0.5 text-[9px] font-medium text-[#B45309]">
                <UtensilsCrossed size={10} /> 实时
              </span>
            </div>
            <div className="mt-2 space-y-1">
              {canteens.slice(0, 3).map((c) => {
                const meta = CROWDING_META[c.crowding];
                return (
                  <div key={c.id} className="flex items-center gap-1.5">
                    <i className="h-1.5 w-1.5 rounded-full" style={{ background: meta.dot }} />
                    <span className="min-w-0 flex-1 truncate text-[9.5px] text-ink-500">{c.name}</span>
                    <span className="text-[9px] font-semibold" style={{ color: meta.color }}>{meta.label}</span>
                  </div>
                );
              })}
            </div>
            <div
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                const picked = recommendDish(campusId);
                if (picked) {
                  setBlind(picked);
                  toast(`盲盒开奖：${picked.name}`, 'success');
                }
              }}
              className="mt-2 flex items-center justify-between rounded-lg bg-[#FFEDD5]/70 px-2 py-1.5 active:scale-[0.98]"
            >
              <span className="flex items-center gap-1 text-[9.5px] font-semibold text-[#9A3412]">
                <Dices size={11} />
                {selectedDish ? selectedDish.name : '今天吃什么'}
              </span>
              <span className="text-[8.5px] text-[#B45309]">摇一摇</span>
            </div>
          </button>

          <button
            onClick={() => navigate('/study-seats')}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#EDF6FF] to-white p-3 text-left shadow-soft active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-ink-800">校园实时位</span>
              <Library size={12} className="text-hohai-500" />
            </div>
            <div className="mt-2 flex items-end gap-1">
              <span className="tnum text-[24px] font-black leading-none text-hohai-700">{seatTotal}</span>
              <span className="pb-0.5 text-[8.5px] text-ink-400">个自习余位</span>
            </div>
            <div className="mt-2 space-y-1 text-[9.5px] text-ink-500">
              <div className="flex items-center gap-1">
                <Bike size={10} className="text-hohai-400" />
                电单车 <b className="text-ink-700">{bikes.total}</b> 辆可借
              </div>
              <div className="flex items-center gap-1">
                <BusFront size={10} className="text-hohai-400" />
                {nextBus.name} <b className="text-ink-700">{nextBus.nextMinutes}</b> 分钟
              </div>
            </div>
            <div className="mt-1.5 text-[8px] text-ink-300">AI 预测 · 实时刷新</div>
          </button>

          <button
            onClick={() => navigate('/academics?tab=career')}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#F1F5FF] to-white p-3 text-left shadow-soft active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-ink-800">考研与校招</span>
              <CalendarClock size={12} className="text-[#335E8C]" />
            </div>
            <div className="mt-2 flex items-baseline gap-1">
              <span className="tnum text-[22px] font-black leading-none text-[#335E8C]">{daysToExam()}</span>
              <span className="text-[8.5px] text-ink-400">天后考研初试</span>
            </div>
            <div className="mt-2 rounded-lg bg-white/80 px-2 py-1.5">
              <div className="truncate text-[9.5px] font-semibold text-ink-700">{todayTalk?.company ?? '三峡集团宣讲会'}</div>
              <div className="mt-0.5 truncate text-[8px] text-ink-400">{todayTalk?.time ?? '周三 15:00'} · 一键加入课表</div>
            </div>
            <div className="mt-1.5 text-[8px] text-ink-300">本日宣讲会 {careers.filter((c) => c.type === 'talk').length} 场</div>
          </button>

          <button
            onClick={() => navigate('/market?tab=errand')}
            className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#FFF1F4] to-white p-3 text-left shadow-soft active:scale-[0.98]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-ink-800">集市跑腿</span>
              <Flame size={12} className="text-danger" />
            </div>
            <div className="mt-2 flex items-end gap-1">
              <span className="tnum text-[22px] font-black leading-none text-danger">¥{Math.max(0, ...openErrands.map((e) => e.reward))}</span>
              <span className="pb-0.5 text-[8.5px] text-ink-400">当前校区急单赏金</span>
            </div>
            <div className="mt-2 truncate text-[9.5px] text-ink-600">
              二手上新：{secondhand[0]?.title ?? '暂无'}
            </div>
            <div className="mt-1.5 text-[8px] text-ink-300">{openErrands.length} 个急单待接 · 30 分钟达</div>
          </button>
        </div>

        {/* 第 4 层：小红书双列精选 */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between px-1">
            <div className="flex items-center gap-1">
              <Sparkles size={14} className="text-[#C8A24A]" />
              <span className="text-[15px] font-bold text-ink-900">校园精选</span>
              <span className="text-[9px] text-ink-300">三校同看</span>
            </div>
            <span className="text-[9px] text-ink-400">{CAMPUS_NAME[campusId]}优先</span>
          </div>

          <Segmented<FeedTab>
            size="sm"
            value={feedTab}
            onChange={setFeedTab}
            options={[
              { value: 'all', label: '全部精选' },
              { value: 'dishes', label: '自选菜牌' },
              { value: 'treehole', label: '热议树洞' },
              { value: 'proposal', label: '校园共创' },
            ]}
            className="mb-2.5"
          />

          {feedTab === 'dishes' ? (
            <div className="columns-2 gap-2 [column-fill:_balance]">
              {dishes.slice(0, 8).map((dish) => (
                <button
                  key={dish.id}
                  onClick={() => navigate('/canteen/self-select')}
                  className="mb-2 block w-full break-inside-avoid overflow-hidden rounded-xl bg-white text-left shadow-soft active:scale-[0.98]"
                >
                  <SafeImage src={dish.image} alt={dish.name} kind="food" className="h-[104px] w-full" rounded="rounded-none" />
                  <div className="p-2">
                    <div className="line-2 text-[11px] font-semibold leading-snug text-ink-800">{dish.name}</div>
                    <div className="mt-1 flex items-center justify-between">
                      <span className="text-[12px] font-black text-danger">¥{dish.price}</span>
                      <Tag color={DISH_STATUS_META[dish.status].color} bg={DISH_STATUS_META[dish.status].bg}>
                        {DISH_STATUS_META[dish.status].label}
                      </Tag>
                    </div>
                    <div className="mt-1 text-[8px] text-ink-300">
                      {canteens.find((c) => c.id === dish.canteenId)?.name} · 热度 {dish.heat}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          ) : feedTab === 'proposal' ? (
            <div className="space-y-2">
              {proposals.slice(0, 4).map((p) => (
                <ProposalCard key={p.id} item={p} onClick={() => navigate('/repair-proposal')} />
              ))}
            </div>
          ) : (
            <div className="columns-2 gap-2 [column-fill:_balance]">
              {feedPosts.slice(0, 8).map((post) => (
                <div
                  key={post.id}
                  className="mb-2 break-inside-avoid overflow-hidden rounded-xl bg-white shadow-soft"
                  onClick={() => navigate(`/square?tab=${post.kind === 'treehole' ? 'treehole' : 'recommend'}`)}
                >
                  {post.images[0] && (
                    <SafeImage src={post.images[0]} alt={post.title} kind={post.images[0] ? 'campus' : 'club'} className="h-[110px] w-full" rounded="rounded-none" />
                  )}
                  <div className="p-2">
                    <div className="line-2 text-[11px] font-semibold leading-snug text-ink-800">{post.title}</div>
                    {!post.images[0] && <div className="line-3 mt-1 text-[9.5px] leading-relaxed text-ink-400">{post.content}</div>}
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="flex min-w-0 items-center gap-1 text-[8px] text-ink-400">
                        <span className="flex h-4 w-4 items-center justify-center rounded-full bg-hohai-50 text-[7px] font-bold text-hohai-600">
                          {post.authorName.slice(0, 1)}
                        </span>
                        <span className="truncate">{post.authorName}</span>
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleLike(post.id);
                        }}
                        className={cn('flex items-center gap-0.5 text-[8.5px]', liked[post.id] ? 'text-danger' : 'text-ink-400')}
                      >
                        <Heart size={10} fill={liked[post.id] ? '#F43F5E' : 'none'} />
                        {post.likes + (liked[post.id] ? 1 : 0)}
                      </button>
                    </div>
                    <div className="mt-1 text-[7.5px] text-ink-300">{formatRelative(post.createdAt)} · {CAMPUS_NAME[post.campusId]}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 flex items-center justify-center gap-1 text-[8.5px] text-ink-300">
          <BadgeCheck size={10} />
          河海不择细流，故能就其深 · 你的每一分浪花都在建设校园 · v{APP_VERSION}
        </div>
      </div>
    </div>
  );
}

function ProposalCard({ item, onClick }: { item: ProposalAndRepair; onClick: () => void }) {
  const doneSteps = item.timeline.filter((t) => t.done).length;
  return (
    <button onClick={onClick} className="w-full rounded-xl bg-white p-3 text-left shadow-soft active:scale-[0.99]">
      <div className="flex items-center justify-between">
        <Tag color="#92600A" bg="#FFF7E6">
          {item.kind === 'repair' ? '极速报修' : '河海金点子'}
        </Tag>
        <span className="text-[8.5px] text-ink-300">{doneSteps}/4 步</span>
      </div>
      <div className="mt-1.5 line-2 text-[11.5px] font-semibold leading-snug text-ink-800">{item.title}</div>
      <div className="mt-1.5 flex items-center gap-1">
        {item.timeline.map((s) => (
          <i key={s.key} className={cn('h-1 flex-1 rounded-full', s.done ? 'bg-hohai-500' : 'bg-hohai-100')} />
        ))}
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[8.5px] text-ink-400">
        <span className="flex items-center gap-0.5">
          <ThumbsUp size={9} /> {item.supports} 人附议
        </span>
        <span className="flex items-center gap-0.5 text-hohai-600">
          <MapPin size={9} /> {item.location.slice(0, 8)}
        </span>
      </div>
    </button>
  );
}
