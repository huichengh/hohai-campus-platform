import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Gift, Ticket, Trophy } from 'lucide-react';
import {
  BackHeader,
  Card,
  EmptyState,
  ProgressBar,
  PrimaryButton,
  SectionHeader,
  Segmented,
  Sheet,
  Tag,
} from '../components/ui';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../store/AppProvider';
import { WELFARE_ZONES } from '../shared/constants';
import { CAMPUS_NAME, cn, formatDateTime } from '../shared/utils';
import {
  dormRanking,
  getWeeklyPoints,
  listRedemptions,
  listSkins,
  listWelfare,
  redeemWelfare,
} from '../services/dataService';
import type { WelfareItem } from '../shared/types';

type WelfareZone = WelfareItem['zone'];

interface RedeemPayload {
  itemId: string;
  title: string;
  points: number;
  status: string;
  code: string;
}

interface RankRowView {
  rank: number;
  building: string;
  points: number;
}

const PODIUM = [
  { key: 'second', height: 'h-[58px]', color: '#93A6B8', bg: '#F1F5F9' },
  { key: 'first', height: 'h-[74px]', color: '#C8A24A', bg: '#FFF7E6' },
  { key: 'third', height: 'h-[50px]', color: '#C98A5B', bg: '#FFF1E6' },
];

export function Welfare() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { campusId, rev, bump, user, points, growthPoints, level, toast } = useApp();
  /* 「我的楼栋」仅在浏览校区与常驻校区一致时展示 */
  const atHomeCampus = campusId === user.homeCampusId;
  const zoneParam = params.get('zone') as WelfareZone | null;
  const [zone, setZone] = useState<WelfareZone>(
    zoneParam && WELFARE_ZONES.some((z) => z.key === zoneParam) ? zoneParam : 'magazine',
  );
  const [target, setTarget] = useState<WelfareItem | null>(null);

  /* URL ?zone= 深链：搜索或跳转直达对应福利分区 */
  useEffect(() => {
    const next = params.get('zone') as WelfareZone | null;
    if (next && WELFARE_ZONES.some((z) => z.key === next)) setZone(next);
  }, [params]);

  const pickZone = (next: WelfareZone) => {
    setZone(next);
    const nextParams = new URLSearchParams(params);
    nextParams.set('zone', next);
    setParams(nextParams, { replace: true });
  };

  const weekly = useMemo(() => getWeeklyPoints(), [rev, campusId]);
  const ranking = useMemo(() => dormRanking(campusId), [rev, campusId]);
  const top8 = useMemo(() => ranking.slice(0, 8), [ranking]);
  const items = useMemo(() => listWelfare().filter((w) => w.zone === zone), [rev, zone, campusId]);
  const records = useMemo(() => listRedemptions().filter((r) => r.userId === user.id), [rev, user.id, campusId]);
  const skins = useMemo(() => listSkins(), [rev]);

  const podiumRows: (RankRowView | undefined)[] = [top8[1], top8[0], top8[2]];

  const doRedeem = () => {
    if (!target) return;
    const res = redeemWelfare(target.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setTarget(null);
      bump();
    }
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="优惠福利"
        subtitle={`${CAMPUS_NAME[campusId]} · 浪花兑换与宿舍荣誉榜`}
        onBack={() => navigate(-1)}
      />

      <div className="px-3 pt-2">
        <div className="overflow-hidden rounded-2xl bg-white shadow-soft">
          <div className="hohai-gradient px-3.5 py-3.5 text-white">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-[10px] text-white/70">可用浪花积分</div>
                <div className="tnum mt-0.5 text-[28px] font-black leading-none">{points}</div>
                <div className="mt-1 text-[9.5px] text-white/80">成长值 {growthPoints} · {level.current.name}</div>
              </div>
              <div className="text-right">
                <div className="rounded-full bg-white/20 px-2 py-0.5 text-[9.5px]">兑换福利不扣成长值</div>
                <div className="mt-1 text-[9.5px] text-white/80">本周贡献 +{weekly} 浪花</div>
              </div>
            </div>
            <div className="mt-3">
              <ProgressBar value={level.progress} color="#FFFFFF" height={5} className="!bg-white/20" />
              <div className="mt-1 flex items-center justify-between text-[9px] text-white/75">
                <span>
                  {level.next ? `成长值再获 ${level.next.min - growthPoints} 分升级「${level.next.name}」` : '已达最高段位「百川治水官」'}
                </span>
                <span className="tnum">{level.progress}%</span>
              </div>
            </div>
          </div>
        </div>

        <SectionHeader
          className="mt-4"
          icon={<Trophy size={14} className="text-[#C8A24A]" />}
          title="数字宿舍楼周贡献荣誉榜"
          subtitle={`${CAMPUS_NAME[campusId]} · 本周前 8`}
        />

        <Card className="p-3">
          <div className="flex items-end justify-center gap-2">
            {podiumRows.map((row, idx) => {
              const meta = PODIUM[idx];
              if (!row) {
                return <div key={meta.key} className="flex-1" />;
              }
              const mine = atHomeCampus && row.building === user.dormBuilding;
              return (
                <div key={row.building} className="flex flex-1 flex-col items-center">
                  <div className="truncate text-[11px] font-bold text-ink-800">{row.building}</div>
                  <div className="tnum text-[9px] text-ink-400">{row.points} 分</div>
                  <div
                    className={cn('mt-1 flex w-full flex-col items-center justify-end rounded-t-xl pb-1.5', meta.height)}
                    style={{ background: meta.bg }}
                  >
                    <span className="tnum text-[16px] font-black leading-none" style={{ color: meta.color }}>
                      {row.rank}
                    </span>
                    {mine && (
                      <span className="mt-1 rounded-full bg-white px-1 text-[7.5px] font-semibold text-hohai-700">
                        我的
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-2 space-y-1">
            {top8.slice(3).map((row) => {
              const mine = atHomeCampus && row.building === user.dormBuilding;
              return (
                <div
                  key={row.building}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-2 py-1.5',
                    mine ? 'bg-hohai-50' : 'bg-transparent',
                  )}
                >
                  <span className="tnum w-4 shrink-0 text-[10px] font-bold text-ink-400">{row.rank}</span>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-ink-700">{row.building}</span>
                  {mine && (
                    <Tag color="#0A6CA8" bg="#EAF3FB">
                      我的楼栋
                    </Tag>
                  )}
                  <span className="tnum shrink-0 text-[10.5px] font-semibold text-hohai-700">{row.points}</span>
                </div>
              );
            })}
          </div>
        </Card>

        {!atHomeCampus && (
          <p className="mt-1.5 rounded-lg bg-[#FFF7E6] px-2.5 py-1.5 text-[9px] leading-relaxed text-[#92600A]">
            当前浏览{CAMPUS_NAME[campusId]}荣誉榜，切回常驻校区（{CAMPUS_NAME[user.homeCampusId]}）后才会高亮「我的楼栋」。
          </p>
        )}

        <div className="mt-4">
          <Segmented<WelfareZone>
            size="sm"
            value={zone}
            onChange={pickZone}
            options={WELFARE_ZONES.map((z) => ({ value: z.key, label: z.label }))}
          />
          <div className="mt-1 px-1 text-[9.5px] text-ink-400">
            {WELFARE_ZONES.find((z) => z.key === zone)?.desc}
          </div>
          {zone === 'utility' && (
            <div className="mt-1 rounded-lg bg-[#ECFDF5] px-2 py-1 text-[8.5px] leading-relaxed text-[#0E6B4F]">
              免费打印券兑换后，可在「宿舍生活 · 云打印」下单时直接核销，0 元取件；海宝皮肤兑换后到「我的 · 海宝皮肤」换装。
            </div>
          )}

          <div className="mt-2 space-y-2">
            {items.length === 0 ? (
              <EmptyState icon={<Gift size={24} />} title="该专区暂无可兑换福利" desc="其他专区的联名与特权也许更适合你" />
            ) : (
              items.map((item) => {
                const owned =
                  item.effect === 'skin' && typeof item.skinId === 'number' && skins.includes(item.skinId);
                return (
                <Card key={item.id} className="p-2.5">
                  <div className="flex gap-2.5">
                    <SafeImage src={item.image} alt={item.title} kind="shop" className="h-[70px] w-[70px] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-bold text-ink-900">{item.title}</span>
                        <Tag color="#9D174D" bg="#FDF2F8">{item.tag}</Tag>
                      </div>
                      <div className="mt-0.5 truncate text-[9.5px] text-ink-400">{item.brand}</div>
                      <div className="mt-1 flex items-baseline gap-1.5">
                        <span className="tnum text-[13px] font-black text-hohai-700">{item.points}</span>
                        <span className="text-[9px] text-ink-400">浪花</span>
                        <span className="text-[9px] text-ink-300 line-through">¥{item.originalPrice}</span>
                      </div>
                      <div className="mt-1 flex items-center justify-between">
                        <span className="text-[9px] text-ink-300">库存 {item.stock}</span>
                        <button
                          onClick={() => setTarget(item)}
                          disabled={owned}
                          className={cn(
                            'rounded-md px-2.5 py-1 text-[10px] font-semibold active:scale-95',
                            owned ? 'bg-hohai-50 text-ink-300' : 'hohai-gradient text-white',
                          )}
                        >
                          {owned ? '已拥有' : '兑换'}
                        </button>
                      </div>
                    </div>
                  </div>
                </Card>
                );
              })
            )}
          </div>
        </div>

        <SectionHeader
          className="mt-4"
          icon={<Ticket size={14} className="text-hohai-500" />}
          title="我的券包"
          subtitle="核销码与兑换状态"
        />

        {records.length === 0 ? (
          <EmptyState icon={<Ticket size={24} />} title="还没有兑换记录" desc="去上方专区用浪花换一份校园福利" />
        ) : (
          <div className="space-y-2">
            {records.map((r) => {
              const payload = r.payload as unknown as RedeemPayload;
              return (
                <Card key={r.id} className="flex items-center gap-2.5 p-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F8] text-[#9D174D]">
                    <Ticket size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11.5px] font-semibold text-ink-800">{payload.title}</div>
                    <div className="mt-0.5 text-[9px] text-ink-400">
                      核销码 <span className="tnum font-semibold text-hohai-700">{payload.code}</span> · 消耗 {payload.points} 浪花
                    </div>
                    <div className="mt-0.5 text-[8.5px] text-ink-300">{formatDateTime(r.createdAt)}</div>
                  </div>
                  <Tag color="#B45309" bg="#FFF7ED">
                    {payload.status}
                  </Tag>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Sheet open={!!target} onClose={() => setTarget(null)} title="确认兑换">
        {target && (
          <div className="space-y-3">
            <div className="flex gap-2.5">
              <SafeImage src={target.image} alt={target.title} kind="shop" className="h-[76px] w-[76px] shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-bold text-ink-900">{target.title}</div>
                <div className="mt-0.5 text-[10px] text-ink-400">{target.brand}</div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="tnum text-[15px] font-black text-hohai-700">{target.points}</span>
                  <span className="text-[9.5px] text-ink-400">浪花</span>
                  <span className="text-[9.5px] text-ink-300 line-through">¥{target.originalPrice}</span>
                </div>
              </div>
              <Tag color="#9D174D" bg="#FDF2F8">{target.tag}</Tag>
            </div>

            <p className="text-[10.5px] leading-relaxed text-ink-500">{target.description}</p>

            <div className="rounded-xl bg-hohai-50 px-2.5 py-2 text-[10px] leading-relaxed text-ink-500">
              兑换后将扣除 <b className="text-hohai-700">{target.points}</b> 浪花，核销码可在「我的券包」查看。
              当前积分 <b className="text-hohai-700">{points}</b>，
              {points < target.points ? (
                <span className="text-danger">还差 {target.points - points} 分</span>
              ) : (
                <span className="text-ok">积分充足</span>
              )}
              。
            </div>

            <PrimaryButton className="w-full" onClick={doRedeem} icon={<Gift size={14} />}>
              确认兑换
            </PrimaryButton>
          </div>
        )}
      </Sheet>
    </div>
  );
}
