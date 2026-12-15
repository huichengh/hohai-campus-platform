import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  ChevronRight,
  Coffee,
  FileText,
  Lightbulb,
  Megaphone,
  Printer,
  Receipt,
  Timer,
  Trophy,
  Wallet,
  WashingMachine,
  Zap,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  Field,
  PrimaryButton,
  ProgressBar,
  SectionHeader,
  Segmented,
  Sheet,
  Tag,
  inputClass,
} from '../components/ui';
import { HohaiPattern } from '../components/HohaiPattern';
import { useApp } from '../store/AppProvider';
import { CAMPUS_NAME, cn, formatRelative } from '../shared/utils';
import { DORM_NOTICE_META } from '../shared/constants';
import {
  countPrintCoupons,
  dormRanking,
  getDorm,
  listDevices,
  listDormNotices,
  listMyIotOrders,
  payDormBill,
  placeIotOrder,
  rechargeDorm,
  sendDormReminder,
  usePrintCoupon,
} from '../services/dataService';
import type { DeviceStatus, IotOrder } from '../shared/types';

const PRESETS = [20, 50, 100, 200];

const TIPS = [
  '空调 26℃ 制冷最省电，睡前开 2 小时定时，约可省下 15% 电量。',
  '洗衣机凑满一桶再洗，比多次少量洗涤每次约省水 30L。',
  '出门前关掉插排总开关，待机电器耗电可占宿舍用电的 8%。',
];

const WASHER_SERVICES = [
  { key: 'spin', label: '单脱水', minutes: 10, price: 1 },
  { key: 'quick', label: '快洗 20 分钟', minutes: 20, price: 3 },
  { key: 'standard', label: '标准洗 35 分钟', minutes: 35, price: 4 },
  { key: 'strong', label: '强力洗 45 分钟', minutes: 45, price: 5 },
];

const COFFEE_DRINKS = [
  { key: 'americano', label: '美式', price: 8 },
  { key: 'latte', label: '拿铁', price: 12 },
  { key: 'coconut', label: '生椰拿铁', price: 14 },
  { key: 'cocoa', label: '热可可', price: 10 },
];

type DormTab = 'utility' | 'print' | 'coffee';

const mmss = (seconds: number) =>
  `${String(Math.floor(Math.max(0, seconds) / 60)).padStart(2, '0')}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;

function deviceStatusTag(device: DeviceStatus) {
  return device.status === 'online' ? (
    <Tag color="#0E9F6E" bg="#ECFDF5">在线</Tag>
  ) : (
    <Tag color="#BE123C" bg="#FFF1F2">维护中</Tag>
  );
}

export function DormLife() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { campusId, rev, bump, toast, role } = useApp();
  const dorm = useMemo(() => getDorm(), [rev]);
  const ranking = useMemo(() => dormRanking(dorm.campusId), [dorm.campusId, rev]);
  const notices = useMemo(() => listDormNotices(dorm.campusId, dorm.building), [dorm.campusId, dorm.building, rev]);
  const devices = useMemo(() => listDevices(dorm.campusId), [dorm.campusId, rev]);
  const campusDevices = useMemo(() => listDevices(campusId), [campusId, rev]);
  const printCoupons = useMemo(() => countPrintCoupons(), [rev]);
  const rawTab = searchParams.get('tab');
  const [tab, setTab] = useState<DormTab>(
    rawTab === 'print' || rawTab === 'coffee' || rawTab === 'utility' ? rawTab : 'utility',
  );
  const [tick, setTick] = useState(Date.now());

  const [rechargeOpen, setRechargeOpen] = useState(false);
  const [amount, setAmount] = useState('50');

  const [washerTarget, setWasherTarget] = useState<DeviceStatus | null>(null);
  const [washerService, setWasherService] = useState(WASHER_SERVICES[2].key);
  const [selfClean, setSelfClean] = useState(false);
  const [emptyWatched, setEmptyWatched] = useState<Record<string, boolean>>({});

  const [printerTargetId, setPrinterTargetId] = useState('');
  const [printFile, setPrintFile] = useState('');
  const [printColor, setPrintColor] = useState<'bw' | 'color'>('bw');
  const [printDuplex, setPrintDuplex] = useState<'single' | 'double'>('single');
  const [printCopies, setPrintCopies] = useState('1');
  const [useCoupon, setUseCoupon] = useState(false);

  const [coffeeTargetId, setCoffeeTargetId] = useState('');
  const [coffeeDrink, setCoffeeDrink] = useState(COFFEE_DRINKS[1].key);
  const [coffeeTemp, setCoffeeTemp] = useState<'ice' | 'hot'>('hot');
  const [coffeeSugar, setCoffeeSugar] = useState<'none' | 'half' | 'full'>('half');

  const washers = devices.filter((d) => d.type === 'washer');
  const printers = campusDevices.filter((d) => d.type === 'printer');
  const coffees = campusDevices.filter((d) => d.type === 'coffee');
  const printerTarget = printers.find((p) => p.id === printerTargetId) ?? printers[0];
  const coffeeTarget = coffees.find((c) => c.id === coffeeTargetId) ?? coffees[0];
  const washerOrders = useMemo(() => listMyIotOrders(dorm.campusId, 'washer'), [rev, dorm.campusId]);
  const printOrders = useMemo(() => listMyIotOrders(campusId, 'printer'), [rev, campusId]);
  const coffeeOrders = useMemo(() => listMyIotOrders(campusId, 'coffee'), [rev, campusId]);

  const elecPercent = Math.min(100, Math.round((dorm.electricity / 60) * 100));
  const idx = ranking.findIndex((r) => r.building === dorm.building);
  const start = Math.max(0, Math.min(ranking.length - 5, (idx < 0 ? 0 : idx) - 2));
  const nearby = ranking.slice(start, start + 5);

  /* 打印机 / 咖啡机默认选中首台在线设备，初始化与设备列表变化时都生效 */
  useEffect(() => {
    const firstOnlineId = (list: DeviceStatus[]) =>
      (list.find((d) => d.status === 'online') ?? list[0])?.id ?? '';
    setPrinterTargetId((prev) =>
      prev && printers.some((p) => p.id === prev && p.status === 'online') ? prev : firstOnlineId(printers),
    );
    setCoffeeTargetId((prev) =>
      prev && coffees.some((c) => c.id === prev && c.status === 'online') ? prev : firstOnlineId(coffees),
    );
  }, [printers, coffees]);

  /* 洗衣机 / 咖啡制作倒计时刷新；到点完单由 AppProvider 全局 5 秒定时器统一处理 */
  useEffect(() => {
    const timer = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const runningSince = (orders: IotOrder[]) =>
    new Map(
      orders
        .filter((o) => o.status !== 'done' && o.endsAt && new Date(o.endsAt).getTime() > tick)
        .map((o) => [o.deviceId, o]),
    );
  const activeWashers = runningSince(washerOrders);

  /** 设备物理占用：listDevices 已结合全站 running 订单计算 occupiedUntil */
  const deviceBusy = (device: DeviceStatus) =>
    Boolean(device.occupiedUntil && new Date(device.occupiedUntil).getTime() > tick);
  const busyLeft = (device: DeviceStatus) =>
    device.occupiedUntil ? Math.max(0, Math.ceil((new Date(device.occupiedUntil).getTime() - tick) / 1000)) : 0;

  const onRecharge = () => {
    const value = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(value) || value < 1) {
      toast('单次充值金额不少于 1 元', 'error');
      return;
    }
    if (value > 2000) {
      toast('单次充值金额不超过 2000 元', 'error');
      return;
    }
    const res = rechargeDorm(value);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setRechargeOpen(false);
      bump();
    }
  };

  const pay = (billId: string) => {
    const res = payDormBill(billId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const watchEmptyWasher = (deviceId: string) => {
    const res = sendDormReminder('empty');
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setEmptyWatched((m) => ({ ...m, [deviceId]: true }));
      bump();
    }
  };

  const remindLeftClothes = () => {
    const res = sendDormReminder('left');
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const submitWasher = () => {
    if (!washerTarget) return;
    if (washerTarget.status === 'maintain') {
      toast('该洗衣机正在维护，请选择其他空闲机器', 'error');
      return;
    }
    if (activeWashers.has(washerTarget.id) || deviceBusy(washerTarget)) {
      toast('该洗衣机正在使用中，请等待本次洗涤完成', 'error');
      return;
    }
    const service = WASHER_SERVICES.find((s) => s.key === washerService) ?? WASHER_SERVICES[2];
    const total = service.price + (selfClean ? 0.5 : 0);
    const endsAt = new Date(Date.now() + service.minutes * 60000).toISOString();
    const res = placeIotOrder({
      campusId: dorm.campusId,
      deviceId: washerTarget.id,
      amount: total,
      detail: `${washerTarget.building} · ${service.label}${selfClean ? ' + 筒自洁' : ''}`,
      status: 'running',
      endsAt,
    });
    void res.then((result) => {
      toast(result.ok ? `已支付 ¥${total.toFixed(1)}，洗衣机启动成功` : result.message, result.ok ? 'success' : 'error');
      if (result.ok) {
        setWasherTarget(null);
        setSelfClean(false);
        bump();
      }
    });
  };

  const submitPrint = async () => {
    const target = printerTarget;
    if (!target) return;
    if (!printFile) {
      toast('请先选择文件，或使用示例期末复习 PDF', 'error');
      return;
    }
    if (target.status === 'maintain') {
      toast('该打印机正在维护，请选择其他点位', 'error');
      return;
    }
    const copies = Math.max(1, Math.min(20, Number(printCopies) || 1));
    const detail = `${printFile} · ${printColor === 'bw' ? '黑白' : '彩印'} · ${printDuplex === 'double' ? '双面' : '单面'} × ${copies} 份`;
    const wantCoupon = useCoupon && printCoupons > 0;
    // 先远程确认下单成功，再核销打印券，避免设备异常白扣券
    const res = await placeIotOrder({
      campusId,
      deviceId: target.id,
      amount: wantCoupon ? 0 : copies * (printColor === 'color' ? 0.5 : 0.1),
      detail: wantCoupon ? `${detail} · 打印券核销` : detail,
      status: 'accepted',
      endsAt: new Date(Date.now() + 15 * 1000).toISOString(),
    });
    if (!res.ok) {
      toast(res.message, 'error');
      return;
    }
    const couponUsed = wantCoupon ? usePrintCoupon() : false;
    toast(`${couponUsed ? '已核销免费打印券，' : ''}已确认发送打印 · 请在打印机直接取纸`, 'success');
    setPrintFile('');
    setUseCoupon(false);
    bump();
  };

  const submitCoffee = () => {
    const target = coffeeTarget;
    if (!target) return;
    if (target.status === 'maintain') {
      toast('该咖啡机正在维护，请选择其他教学楼点位', 'error');
      return;
    }
    if (deviceBusy(target)) {
      toast('该咖啡机正在制作中，请稍候再下单', 'error');
      return;
    }
    const drink = COFFEE_DRINKS.find((d) => d.key === coffeeDrink) ?? COFFEE_DRINKS[1];
    const sugarText = coffeeSugar === 'none' ? '无糖' : coffeeSugar === 'half' ? '半糖' : '全糖';
    const res = placeIotOrder({
      campusId,
      deviceId: target.id,
      amount: drink.price,
      detail: `${drink.label} · ${coffeeTemp === 'ice' ? '冰' : '热'} · ${sugarText}`,
      status: 'running',
      endsAt: new Date(Date.now() + 90 * 1000).toISOString(),
    });
    void res.then((result) => {
      toast(result.ok ? `已下单 ${drink.label}，制作完成后请直接取杯` : result.message, result.ok ? 'success' : 'error');
      if (result.ok) bump();
    });
  };

  const renderOrderProgress = (order: IotOrder, label: string) => {
    if (!order.endsAt) return null;
    const totalMs = new Date(order.endsAt).getTime() - new Date(order.createdAt).getTime();
    const leftMs = new Date(order.endsAt).getTime() - tick;
    const percent = Math.max(0, Math.min(100, Math.round((1 - leftMs / Math.max(totalMs, 1)) * 100)));
    return (
      <div className="mt-1.5">
        <div className="flex items-center justify-between text-[8.5px] text-ink-400">
          <span>{label}</span>
          <span className="tnum">{order.status === 'done' ? '已完成' : mmss(Math.ceil(leftMs / 1000))}</span>
        </div>
        <ProgressBar value={order.status === 'done' ? 100 : percent} color="#0A6CA8" height={4} className="mt-1" />
      </div>
    );
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="宿舍生活"
        subtitle={`${CAMPUS_NAME[dorm.campusId]} · ${dorm.building} ${dorm.room}`}
        onBack={() => navigate(-1)}
        right={
          role === 'student' ? (
            <button
              onClick={() => setRechargeOpen(true)}
              className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
            >
              <Wallet size={12} />
              充值
            </button>
          ) : undefined
        }
      />

      <div className="px-3 pt-2">
        {notices.length > 0 && (
          <Card
            className={cn(
              'mb-2.5 overflow-hidden',
              notices.some((n) => n.urgent) && 'border-[#FDA4AF] ring-1 ring-[#FDA4AF]/40',
            )}
          >
            <div
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 text-[9.5px] font-bold',
                notices.some((n) => n.urgent) ? 'bg-[#FFF1F2] text-[#BE123C]' : 'bg-[#FFF7EC] text-[#B45309]',
              )}
            >
              <Megaphone size={11} />
              宿管公告栏 · 置顶
              {notices.some((n) => n.urgent) && (
                <span className="rounded-full bg-white px-1.5 py-[1px] text-[8px] font-semibold text-danger">紧急</span>
              )}
              <span className="ml-auto text-[8px] font-normal opacity-70">后勤宿管实时同步</span>
            </div>
            {notices.slice(0, 2).map((n) => {
              const meta = DORM_NOTICE_META[n.type];
              return (
                <div key={n.recordId} className="border-t border-hohai-50 px-3 py-2">
                  <div className="flex items-center gap-1.5">
                    <Tag color={meta.color} bg={meta.bg}>{meta.label}</Tag>
                    <Tag color="#51677D" bg="#F1F5F9">{n.building}</Tag>
                    {n.urgent && <Tag color="#BE123C" bg="#FFF1F2">紧急</Tag>}
                    <span className="ml-auto text-[8px] text-ink-300">{formatRelative(n.createdAt)}</span>
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-ink-900">{n.title}</div>
                  <p className="mt-0.5 line-2 text-[9.5px] leading-relaxed text-ink-500">{n.content}</p>
                </div>
              );
            })}
          </Card>
        )}

        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'utility', label: '电费与洗衣' },
            { value: 'print', label: '云打印' },
            { value: 'coffee', label: '教学楼咖啡' },
          ]}
        />

        {tab === 'utility' &&
          (role !== 'student' ? (
            <Card className="mt-2.5 p-4">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink-800">
                <Wallet size={14} className="text-hohai-600" />
                宿舍电费仅学生本人可用
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-ink-500">
                为保护学生账户隐私，教师 / 后勤 / 游客不可查看或代缴学生宿舍电费。你可以继续使用云打印与教学楼咖啡，或切换到学生端查看。
              </p>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  onClick={() => setTab('print')}
                  className="rounded-xl bg-hohai-50 py-2 text-[10.5px] font-semibold text-hohai-700 active:scale-[0.99]"
                >
                  去云打印
                </button>
                <button
                  onClick={() => setTab('coffee')}
                  className="rounded-xl bg-[#FFF7EC] py-2 text-[10.5px] font-semibold text-[#B45309] active:scale-[0.99]"
                >
                  去教学楼咖啡
                </button>
              </div>
              <p className="mt-2 text-[8.5px] text-ink-300">需要查看电费请到「我的」切换为学生端 · 海宝同学</p>
            </Card>
          ) : (
            <div className="mt-2.5">
            <Card
              className="relative overflow-hidden rounded-2xl border-0 p-3.5 text-white shadow-md"
              style={{ background: 'linear-gradient(135deg, #004B97 0%, #00A6D6 100%)' }}
            >
              <HohaiPattern className="z-0" color="#FFFFFF" opacity={0.15} />
              <div className="relative z-10">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[9.5px] text-white/70">宿舍电费 · 与门禁楼栋一致</div>
                    <div className="mt-1 text-[19px] font-black leading-tight">
                      {dorm.building} {dorm.room}
                    </div>
                    <div className="mt-1 text-[9.5px] text-white/70">{CAMPUS_NAME[dorm.campusId]} · 学生宿舍区</div>
                  </div>
                  <div className="shrink-0 rounded-2xl bg-white/15 px-2.5 py-2 text-right">
                    <div className="text-[8px] text-white/70">账户余额</div>
                    <div className="tnum mt-0.5 text-[18px] font-black leading-none">¥{dorm.balance.toFixed(1)}</div>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2">
                  <div className="rounded-xl bg-white/12 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[9px] text-white/75">
                      <Zap size={10} /> 剩余电量
                    </div>
                    <div className="tnum mt-0.5 text-[15px] font-black leading-none">
                      {dorm.electricity.toFixed(1)}
                      <span className="ml-0.5 text-[8.5px] font-medium text-white/70">kWh</span>
                    </div>
                    <ProgressBar value={elecPercent} color="#FFD9A8" height={4} className="mt-1.5" />
                  </div>
                </div>

                <button
                  onClick={() => setRechargeOpen(true)}
                  className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-white py-2 text-[11px] font-semibold text-hohai-700 active:scale-[0.99]"
                >
                  <Wallet size={12} />
                  在线充值电费，30 秒到账
                </button>
              </div>
            </Card>

            <SectionHeader
              className="mt-4"
              title="洗衣机按次购买"
              subtitle={`${dorm.building}洗衣房 · 空闲机器可直接启动`}
              icon={<WashingMachine size={13} className="text-hohai-600" />}
            />
            <Card className="divide-y divide-hohai-50">
              {washers.map((device) => {
                const running = deviceBusy(device);
                const leftSec = busyLeft(device);
                return (
                <div key={device.id} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
                    <WashingMachine size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-semibold text-ink-800">{device.building}</div>
                    <div className="mt-0.5 flex items-center gap-1 text-[8.5px] text-ink-400">
                      {deviceStatusTag(device)}
                      {running ? (
                        <>
                          <Tag color="#B45309" bg="#FFF7E6">使用中</Tag>
                          <span className="tnum">{mmss(leftSec)}</span>
                        </>
                      ) : (
                        <span>{device.status === 'online' ? '空闲可用' : '师傅维护中'}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button
                      onClick={() => {
                        setWasherTarget(device);
                        setWasherService('standard');
                        setSelfClean(false);
                      }}
                      disabled={device.status === 'maintain' || running}
                      className="rounded-md bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95 disabled:opacity-40"
                    >
                      {running ? '使用中' : '下单洗衣'}
                    </button>
                    <button
                      onClick={() => watchEmptyWasher(device.id)}
                      disabled={!!emptyWatched[device.id]}
                      className="rounded-md px-1 py-0.5 text-[8px] font-medium text-hohai-600 active:scale-95 disabled:text-ink-300"
                    >
                      {emptyWatched[device.id] ? '已开启提醒 ✓' : '空机提醒'}
                    </button>
                  </div>
                </div>
                );
              })}
            </Card>

            {washerOrders.length > 0 && (
              <Card className="mt-2 p-2.5">
                <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-ink-700">
                  <Timer size={12} className="text-hohai-600" /> 我的洗衣订单
                </div>
                {washerOrders.slice(0, 2).map((order) => (
                  <div key={order.orderId} className="mt-1.5 rounded-lg bg-hohai-50/70 px-2 py-1.5">
                    <div className="flex items-center justify-between text-[9.5px]">
                      <span className="truncate text-ink-600">{order.detail}</span>
                      <span className="tnum shrink-0 font-bold text-hohai-700">¥{order.amount.toFixed(1)}</span>
                    </div>
                    {renderOrderProgress(order, order.status === 'done' ? '已完成' : '剩余时间')}
                  </div>
                ))}
                <button
                  onClick={remindLeftClothes}
                  className="mt-1.5 w-full rounded-lg bg-white py-1.5 text-[9px] font-semibold text-hohai-700 ring-1 ring-hohai-100 active:scale-[0.99]"
                >
                  洗完未取 · 匿名温和提醒
                </button>
              </Card>
            )}

            <SectionHeader
              className="mt-4"
              title="宿舍电费账单"
              subtitle="近 3 个月 · 缴费后余额实时扣减"
              icon={<Receipt size={13} className="text-hohai-600" />}
            />
            <Card className="divide-y divide-hohai-50">
              {dorm.bills.map((bill) => (
                <div key={bill.id} className="flex items-center gap-2 px-3 py-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
                    <Receipt size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold text-ink-800">{bill.month} 账单</div>
                    <div className="mt-0.5 text-[8.5px] text-ink-400">电 {bill.electricity.toFixed(1)} kWh</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tnum text-[11.5px] font-black text-ink-900">¥{bill.total.toFixed(1)}</div>
                    {bill.paid ? (
                      <span className="text-[8.5px] text-ok">已缴清</span>
                    ) : (
                      <button
                        onClick={() => pay(bill.id)}
                        className="mt-0.5 rounded-md bg-hohai-700 px-2 py-0.5 text-[9px] font-semibold text-white active:scale-95"
                      >
                        缴费
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </Card>

            <SectionHeader
              className="mt-4"
              title="宿舍楼周贡献榜"
              subtitle="本楼附近 5 名 · 周浪花产出"
              icon={<Trophy size={13} className="text-[#C8A24A]" />}
            />
            <Card className="p-1.5">
              {nearby.map((row) => {
                const mine = row.building === dorm.building;
                return (
                  <div
                    key={row.building}
                    className={cn('flex items-center gap-2 rounded-xl px-2 py-1.5', mine && 'bg-hohai-50')}
                  >
                    <span
                      className={cn(
                        'flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-[9px] font-black',
                        row.rank <= 3 ? 'bg-[#FFF3D6] text-[#92600A]' : 'bg-hohai-50 text-ink-400',
                      )}
                    >
                      {row.rank}
                    </span>
                    <span className={cn('min-w-0 flex-1 truncate text-[10.5px]', mine ? 'font-bold text-hohai-700' : 'text-ink-600')}>
                      {row.building}
                      {mine && <span className="ml-1 text-[8px] font-normal text-hohai-500">我的宿舍</span>}
                    </span>
                    <span className="tnum shrink-0 text-[9.5px] text-ink-400">{row.points} 浪花</span>
                  </div>
                );
              })}
            </Card>

            <SectionHeader
              className="mt-4"
              title="节能小贴士"
              subtitle="省下的是电费，也是浪花"
              icon={<Lightbulb size={13} className="text-[#C8A24A]" />}
            />
            <Card className="space-y-1.5 bg-gradient-to-br from-[#F3F8FC] to-white p-3">
              {TIPS.map((tip, i) => (
                <div key={tip} className="flex gap-1.5">
                  <span className="mt-[3px] flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-hohai-100 text-[7.5px] font-bold text-hohai-700">
                    {i + 1}
                  </span>
                  <p className="text-[9.5px] leading-relaxed text-ink-500">{tip}</p>
                </div>
              ))}
              <button
                onClick={() => navigate('/repair-proposal')}
                className="mt-1 flex w-full items-center justify-between rounded-lg bg-white px-2.5 py-2 text-[9.5px] font-semibold text-hohai-700 shadow-sm active:scale-[0.99]"
              >
                发现公共区域浪费？提交节能建议
                <ChevronRight size={12} />
              </button>
            </Card>
          </div>
          ))}

        {tab === 'print' && (
          <div className="mt-2.5 space-y-2.5">
            <Card className="p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink-900">
                <Printer size={14} className="text-hohai-600" />
                云打印下单
              </div>
              <p className="mt-1 text-[9px] leading-relaxed text-ink-400">
                {CAMPUS_NAME[campusId]} · 支持宿舍楼大厅与图书馆自助打印机，确认后直接到打印机取纸。
              </p>

              <div className="mt-2 space-y-1.5">
                {printers.map((device) => (
                  <button
                    key={device.id}
                    onClick={() => setPrinterTargetId(device.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left',
                      printerTarget?.id === device.id ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                    )}
                  >
                    <Printer size={14} className="shrink-0 text-hohai-600" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] font-semibold text-ink-800">{device.building}</span>
                      <span className="mt-0.5 block text-[8.5px] text-ink-400">
                        A4 纸量 {device.status === 'online' ? '充足' : '维护中'}
                      </span>
                    </span>
                    {deviceStatusTag(device)}
                  </button>
                ))}
              </div>

              <div className="mt-2 flex items-center gap-1.5">
                <button
                  onClick={() => document.getElementById('print-file')?.click()}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-hohai-50 py-2 text-[10px] font-semibold text-hohai-700 active:scale-[0.98]"
                >
                  <FileText size={12} />
                  选择本地文件
                </button>
                <button
                  onClick={() => setPrintFile('期末复习.pdf')}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FFF7EC] py-2 text-[10px] font-semibold text-[#B45309] active:scale-[0.98]"
                >
                  <FileText size={12} />
                  示例期末复习 PDF
                </button>
                <input
                  id="print-file"
                  type="file"
                  accept=".pdf,.doc,.docx"
                  className="hidden"
                  onChange={(e) => setPrintFile(e.target.files?.[0]?.name ?? '')}
                />
              </div>
              {printFile && <div className="mt-1.5 truncate text-[9px] text-hohai-700">已选：{printFile}</div>}

              <div className="mt-2 grid grid-cols-3 gap-2">
                <Field label="颜色">
                  <select value={printColor} onChange={(e) => setPrintColor(e.target.value as 'bw' | 'color')} className={inputClass}>
                    <option value="bw">黑白</option>
                    <option value="color">彩印</option>
                  </select>
                </Field>
                <Field label="单双面">
                  <select
                    value={printDuplex}
                    onChange={(e) => setPrintDuplex(e.target.value as 'single' | 'double')}
                    className={inputClass}
                  >
                    <option value="single">单面</option>
                    <option value="double">双面</option>
                  </select>
                </Field>
                <Field label="份数">
                  <input
                    value={printCopies}
                    onChange={(e) => setPrintCopies(e.target.value)}
                    type="number"
                    min={1}
                    max={20}
                    className={inputClass}
                  />
                </Field>
              </div>

              <button
                onClick={() => setUseCoupon((v) => !v)}
                disabled={printCoupons <= 0}
                className="mt-2 flex w-full items-center justify-between rounded-xl bg-hohai-50/70 px-3 py-2 disabled:opacity-55"
              >
                <span className="flex items-center gap-1.5 text-[10px] font-semibold text-ink-700">
                  <BadgeCheck size={13} className="text-[#0E9F6E]" />
                  使用免费打印券（剩余 {printCoupons} 张）
                </span>
                <span className={cn('h-4 w-7 rounded-full p-0.5 transition', useCoupon ? 'bg-[#0E9F6E]' : 'bg-ink-300')}>
                  <span className={cn('block h-3 w-3 rounded-full bg-white transition', useCoupon && 'translate-x-3')} />
                </span>
              </button>

              <PrimaryButton
                className="mt-2.5 w-full"
                onClick={() => {
                  void submitPrint();
                }}
                icon={<Printer size={14} />}
              >
                确认打印
              </PrimaryButton>
            </Card>

            {printOrders.length > 0 && (
              <Card className="p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-900">
                  <BadgeCheck size={13} className="text-[#0E9F6E]" /> 我的打印订单
                </div>
                {printOrders.slice(0, 3).map((order) => (
                  <div key={order.orderId} className="mt-1.5 rounded-xl bg-hohai-50/70 px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-[9.5px] text-ink-600">{order.detail}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[8.5px] text-ink-400">
                      <span>{order.status === 'done' ? '已完成取纸' : '已确认发送打印 · 请在打印机直接取纸'}</span>
                      <span>{formatRelative(order.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}

        {tab === 'coffee' && (
          <div className="mt-2.5 space-y-2.5">
            <Card className="p-3">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-ink-900">
                <Coffee size={14} className="text-[#B45309]" />
                教学楼咖啡
              </div>
              <p className="mt-1 text-[9px] leading-relaxed text-ink-400">
                {CAMPUS_NAME[campusId]} · 咖啡机状态与后勤工作台维护开关实时联动，下单后直接查看制作进度。
              </p>

              <div className="mt-2 space-y-1.5">
                {coffees.map((device) => {
                  const running = deviceBusy(device);
                  const leftSec = busyLeft(device);
                  return (
                  <button
                    key={device.id}
                    onClick={() => setCoffeeTargetId(device.id)}
                    disabled={device.status === 'maintain' || !!running}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left disabled:opacity-60',
                      coffeeTarget?.id === device.id ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                    )}
                  >
                    <Coffee size={14} className="shrink-0 text-[#B45309]" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[10.5px] font-semibold text-ink-800">{device.building}</span>
                      <span className="mt-0.5 block text-[8.5px] text-ink-400">
                        {running ? `使用中 · 剩余 ${mmss(leftSec)}` : '现磨 · 约 90 秒出杯'}
                      </span>
                    </span>
                    {running ? <Tag color="#B45309" bg="#FFF7E6">使用中</Tag> : deviceStatusTag(device)}
                  </button>
                  );
                })}
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <Field label="饮品">
                  <select value={coffeeDrink} onChange={(e) => setCoffeeDrink(e.target.value)} className={inputClass}>
                    {COFFEE_DRINKS.map((drink) => (
                      <option key={drink.key} value={drink.key}>
                        {drink.label} ¥{drink.price}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="温度">
                  <select value={coffeeTemp} onChange={(e) => setCoffeeTemp(e.target.value as 'ice' | 'hot')} className={inputClass}>
                    <option value="hot">热</option>
                    <option value="ice">冰</option>
                  </select>
                </Field>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {[
                  { key: 'none', label: '无糖' },
                  { key: 'half', label: '半糖' },
                  { key: 'full', label: '全糖' },
                ].map((sugar) => (
                  <button
                    key={sugar.key}
                    onClick={() => setCoffeeSugar(sugar.key as 'none' | 'half' | 'full')}
                    className={cn(
                      'rounded-lg border py-1.5 text-[10px] font-semibold',
                      coffeeSugar === sugar.key ? 'border-hohai-600 bg-hohai-50 text-hohai-700' : 'border-hohai-100 text-ink-500',
                    )}
                  >
                    {sugar.label}
                  </button>
                ))}
              </div>

              <PrimaryButton className="mt-2.5 w-full" onClick={submitCoffee} icon={<Coffee size={14} />}>
                确认下单
              </PrimaryButton>
            </Card>

            {coffeeOrders.length > 0 && (
              <Card className="p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-900">
                  <Timer size={13} className="text-hohai-600" /> 我的咖啡订单
                </div>
                {coffeeOrders.slice(0, 3).map((order) => (
                  <div key={order.orderId} className="mt-1.5 rounded-xl bg-[#FFFBF3] px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-[9.5px] text-ink-600">{order.detail}</span>
                    </div>
                    {renderOrderProgress(order, order.status === 'done' ? '制作完成 · 请直接取杯' : '制作进度')}
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}
      </div>

      <Sheet
        open={!!washerTarget}
        onClose={() => setWasherTarget(null)}
        title={`洗衣机下单 · ${washerTarget?.building ?? ''}`}
        footer={
          <PrimaryButton className="w-full" onClick={submitWasher} icon={<WashingMachine size={14} />}>
            支付并启动
          </PrimaryButton>
        }
      >
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            {WASHER_SERVICES.map((service) => (
              <button
                key={service.key}
                onClick={() => setWasherService(service.key)}
                className={cn(
                  'rounded-xl border px-2.5 py-2 text-left',
                  washerService === service.key ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                )}
              >
                <div className="text-[11px] font-bold text-ink-800">{service.label}</div>
                <div className="mt-0.5 text-[9px] text-ink-400">{service.minutes} 分钟 · ¥{service.price}</div>
              </button>
            ))}
          </div>
          <button
            onClick={() => setSelfClean((v) => !v)}
            className="flex w-full items-center justify-between rounded-xl bg-hohai-50/70 px-3 py-2"
          >
            <span className="text-[10px] font-semibold text-ink-700">加购筒自洁</span>
            <span className="text-[10px] font-bold text-hohai-700">+¥0.5</span>
            <span className={cn('h-4 w-7 rounded-full p-0.5 transition', selfClean ? 'bg-hohai-700' : 'bg-ink-300')}>
              <span className={cn('block h-3 w-3 rounded-full bg-white transition', selfClean && 'translate-x-3')} />
            </span>
          </button>
          <p className="text-[8.5px] leading-relaxed text-ink-400">
            支付成功后机器立即启动并进入运行倒计时，完成时会推送取衣提醒。
          </p>
        </div>
      </Sheet>

      <Sheet
        open={rechargeOpen}
        onClose={() => setRechargeOpen(false)}
        title="宿舍电费充值"
        footer={
          <PrimaryButton className="w-full" onClick={onRecharge} icon={<Wallet size={14} />}>
            确认充值 ¥{Number(amount) || 0}
          </PrimaryButton>
        }
      >
        <div className="space-y-3">
          <div className="rounded-xl bg-hohai-50 px-3 py-2.5">
            <div className="text-[9.5px] text-ink-400">当前电费账户余额</div>
            <div className="tnum text-[22px] font-black leading-tight text-hohai-700">¥{dorm.balance.toFixed(1)}</div>
            <div className="mt-0.5 text-[8.5px] text-ink-400">剩余电量 {dorm.electricity.toFixed(1)} kWh</div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PRESETS.map((v) => (
              <button
                key={v}
                onClick={() => setAmount(String(v))}
                className={cn(
                  'rounded-xl border py-2 text-[12px] font-bold transition',
                  amount === String(v) ? 'border-hohai-600 bg-hohai-50 text-hohai-700' : 'border-hohai-100 bg-white text-ink-600',
                )}
              >
                ¥{v}
              </button>
            ))}
          </div>
          <Field label="充值金额（元）" hint="单次 1 ~ 2000 元，支持两位小数">
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              type="number"
              min={1}
              max={2000}
              step={0.01}
              className={inputClass}
              placeholder="输入充值金额"
            />
          </Field>
          <p className="text-[8.5px] leading-relaxed text-ink-400">
            充值成功会立即更新余额，并写入本机订单流水。
          </p>
        </div>
      </Sheet>
    </div>
  );
}
