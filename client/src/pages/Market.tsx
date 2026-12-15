import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Send,
  ShoppingCart,
  Sparkles,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  EmptyState,
  Field,
  PrimaryButton,
  Segmented,
  Sheet,
  Tag,
  inputClass,
} from '../components/ui';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../store/AppProvider';
import { CAMPUS_NAME, CAMPUS_SHORT, cn, compressImage, formatRelative } from '../shared/utils';
import { ITEM_CONDITIONS, MARKET_CATEGORIES, SHOP_STORES } from '../shared/constants';
import { getDormBuildings } from '../shared/campusGeoConfig';
import {
  addMarketMessage,
  createErrand,
  createMarketItem,
  createShopOrder,
  completeErrand,
  getErrandWallet,
  listErrands,
  listSecondhandOrders,
  listSecondhand,
  listShopOrders,
  listShopSkus,
  orderSecondhand,
  startErrandDelivery,
  takeErrand,
} from '../services/dataService';
import { analyzeItem, type ItemSampleKey } from '../services/aiClient';
import type { ErrandOrder, MarketItem } from '../shared/types';

type MarketTab = 'secondhand' | 'errand' | 'shop';

const TABS: { value: MarketTab; label: string }[] = [
  { value: 'secondhand', label: '二手跳蚤' },
  { value: 'errand', label: '校园跑腿' },
  { value: 'shop', label: '校内商店' },
];

const ERRAND_STATUS: Record<ErrandOrder['status'], { label: string; color: string; bg: string }> = {
  open: { label: '待接单', color: '#0A6CA8', bg: '#EAF3FB' },
  taken: { label: '进行中', color: '#B45309', bg: '#FFF7ED' },
  delivering: { label: '配送中', color: '#5B21B6', bg: '#F5F3FF' },
  done: { label: '已完成', color: '#64748B', bg: '#F1F5F9' },
};

const SAMPLE_IMAGES: Record<ItemSampleKey, string> = {
  textbook: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=480&q=60',
  headphone: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=480&q=60',
};

const IMAGE_HEIGHTS = ['h-[150px]', 'h-[112px]', 'h-[132px]', 'h-[100px]'];

export function Market() {
  const navigate = useNavigate();
  const { campusId, rev, bump, user, role, toast } = useApp();
  const [params, setParams] = useSearchParams();

  const tabParam = params.get('tab');
  const tab: MarketTab = TABS.some((t) => t.value === tabParam) ? (tabParam as MarketTab) : 'secondhand';
  const setTab = (next: MarketTab) => {
    const nextParams = new URLSearchParams(params);
    nextParams.set('tab', next);
    setParams(nextParams, { replace: true });
  };

  /* 二手筛选 */
  const [scope, setScope] = useState<'campus' | 'all'>('campus');
  const [category, setCategory] = useState('');
  const [building, setBuilding] = useState('');
  const [canShipOnly, setCanShipOnly] = useState(false);
  const [selfPick, setSelfPick] = useState(false);
  const sameCampus = campusId === user.homeCampusId;
  const dormBuildings = useMemo(() => getDormBuildings(campusId), [campusId]);

  /* 详情与留言 */
  const [detailId, setDetailId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState('');
  const [offerText, setOfferText] = useState('');

  /* AI 上架 */
  const [listingOpen, setListingOpen] = useState(false);
  const [preview, setPreview] = useState('');
  const [aiSource, setAiSource] = useState('');
  const [sampleKey, setSampleKey] = useState<ItemSampleKey | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [listing, setListing] = useState({
    title: '',
    price: '',
    description: '',
    tags: '',
    category: MARKET_CATEGORIES[0],
    condition: ITEM_CONDITIONS[2],
    canShip: false,
  });
  const listingFileRef = useRef<HTMLInputElement>(null);

  /* 跑腿 */
  const [errandOpen, setErrandOpen] = useState(false);
  const [errandFilter, setErrandFilter] = useState<'all' | 'mine' | 'taken'>('all');
  const [errandForm, setErrandForm] = useState({
    title: '',
    detail: '',
    from: '',
    to: '',
    reward: '5',
    deadlineText: '今天 22:00 前',
  });

  /* 校内商店 */
  const storeParam = params.get('store');
  const [storeId, setStoreId] = useState<string>(
    storeParam && SHOP_STORES.some((s) => s.id === storeParam) ? storeParam : SHOP_STORES[0].id,
  );
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [deliverMode, setDeliverMode] = useState<'pickup' | 'dorm'>('pickup');
  const [deliverTo, setDeliverTo] = useState(
    role === 'student' && sameCampus && /^\d+号楼$/.test(user.dormBuilding) ? user.dormBuilding : dormBuildings[0],
  );
  /* 校区或身份切换后重置配送楼栋，非纯数字楼栋一律回退首个纯数字宿舍楼 */
  const deliverInited = useRef(false);
  useEffect(() => {
    if (!deliverInited.current) {
      deliverInited.current = true;
      return;
    }
    setDeliverTo(
      role === 'student' && sameCampus && /^\d+号楼$/.test(user.dormBuilding) ? user.dormBuilding : dormBuildings[0],
    );
  }, [campusId, role, dormBuildings, sameCampus, user.dormBuilding]);

  /* URL ?store= 深链：切换店铺并支持外部搜索直达 */
  useEffect(() => {
    const target = params.get('store');
    if (target && SHOP_STORES.some((s) => s.id === target)) setStoreId(target);
  }, [params]);

  const secondhand = useMemo(() => listSecondhand(campusId, scope), [rev, campusId, scope]);
  const shopAll = useMemo(() => listShopSkus(campusId), [rev, campusId]);
  const shopSkus = useMemo(() => shopAll.filter((s) => s.storeId === storeId), [shopAll, storeId]);
  const errands = useMemo(() => listErrands(campusId), [rev, campusId]);
  const wallet = useMemo(() => getErrandWallet(), [rev]);
  const shopOrders = useMemo(() => listShopOrders(), [rev]);
  const marketOrders = useMemo(() => listSecondhandOrders(), [rev]);

  const visibleSecondhand = secondhand
    .filter((m) => !category || m.category === category)
    /* 看三校时忽略楼栋筛选，避免跨校区商品被本校楼栋误伤 */
    .filter((m) => scope === 'all' || !building || m.building === building)
    .filter((m) => !canShipOnly || m.canShip)
    .filter((m) => !selfPick || m.building === user.dormBuilding);

  const detail = useMemo(() => secondhand.find((m) => m.id === detailId) ?? null, [secondhand, detailId]);

  const cartRows = shopAll
    .filter((s) => (cart[s.id] ?? 0) > 0)
    .map((s) => ({ sku: s, qty: cart[s.id] }));
  const cartCount = cartRows.reduce((s, r) => s + r.qty, 0);
  const cartTotal = Math.round(cartRows.reduce((s, r) => s + r.sku.price * r.qty, 0) * 10) / 10;
  const cartStoreGroups = useMemo(() => {
    const groups: Record<string, typeof cartRows> = {};
    cartRows.forEach((row) => {
      const key = row.sku.storeId ?? 'edu_super';
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    });
    return groups;
  }, [cartRows]);

  const errandVisible = errands.filter((e) => {
    if (errandFilter === 'mine') return e.publisherId === user.id;
    if (errandFilter === 'taken') return e.takerId === user.id;
    return true;
  });

  const requireLogin = (tip: string): boolean => {
    if (role === 'guest') {
      toast(`${tip}，请先到「我的」完成认证`, 'error');
      navigate('/profile');
      return true;
    }
    return false;
  };

  const toggleCanShip = () => {
    setCanShipOnly((v) => !v);
    if (!canShipOnly) {
      setBuilding('');
      setSelfPick(false);
    }
  };

  /* ---------- AI 拍照上架 ---------- */
  const openListing = () => {
    if (requireLogin('发布闲置需要登录')) return;
    setPreview('');
    setAiSource('');
    setSampleKey(null);
    setListing({
      title: '',
      price: '',
      description: '',
      tags: '',
      category: MARKET_CATEGORIES[0],
      condition: ITEM_CONDITIONS[2],
      canShip: false,
    });
    setListingOpen(true);
  };

  const onPickListingImage = async (file?: File) => {
    if (!file) return;
    try {
      const [forAi, forStore] = await Promise.all([
        compressImage(file, 800, 0.8),
        compressImage(file, 360, 0.7),
      ]);
      setAiSource(forAi);
      setPreview(forStore);
      setSampleKey(null);
      toast('图片已按 800px 识别档 + 360px 存储档双档压缩', 'info');
    } catch {
      toast('图片处理失败，请重试', 'error');
    }
  };

  const runAi = async (sample?: ItemSampleKey) => {
    const source = sample ? SAMPLE_IMAGES[sample] : aiSource || preview;
    if (!source) {
      toast('请先拍照或选择商品图片', 'error');
      return;
    }
    setAiLoading(true);
    try {
      const rec = await analyzeItem(source, sample ?? sampleKey ?? undefined);
      setListing((prev) => ({
        ...prev,
        title: rec.name,
        price: String(rec.price),
        description: rec.desc,
        category: rec.category,
        condition: rec.condition,
      }));
      toast(`AI 已识别：${rec.name} · 建议 ¥${rec.price} · ${rec.condition}`, 'success');
    } catch {
      toast('AI 识别失败，请手动填写', 'error');
    } finally {
      setAiLoading(false);
    }
  };

  const useSample = (key: ItemSampleKey) => {
    setPreview(SAMPLE_IMAGES[key]);
    setAiSource(SAMPLE_IMAGES[key]);
    setSampleKey(key);
    void runAi(key);
  };

  const submitListing = () => {
    if (!listing.title.trim()) {
      toast('请填写商品标题', 'error');
      return;
    }
    const res = createMarketItem({
      title: listing.title.trim(),
      price: Number(listing.price) || 0,
      image: preview,
      description: listing.description.trim() || listing.title.trim(),
      tags: listing.tags.split(/[，,\s]+/).filter(Boolean),
      campusId,
      category: listing.category,
      condition: listing.condition,
      canShip: listing.canShip,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setListingOpen(false);
      setSampleKey(null);
      bump();
    }
  };

  /* ---------- 二手详情 ---------- */
  const sendMessage = () => {
    if (!detail) return;
    if (requireLogin('留言需要登录')) return;
    if (!messageText.trim()) {
      toast('写点想说的话再发送吧', 'error');
      return;
    }
    const res = addMarketMessage(detail.id, messageText, Number(offerText) || undefined);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setMessageText('');
      setOfferText('');
      bump();
    }
  };

  const placeOrder = (item: MarketItem) => {
    if (requireLogin('下单需要登录')) return;
    const res = orderSecondhand(item.id, messageText);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setDetailId(null);
      bump();
    }
  };

  /* ---------- 跑腿 ---------- */
  const submitErrand = () => {
    if (requireLogin('发布跑腿需要登录')) return;
    if (!errandForm.title.trim() || !errandForm.from.trim() || !errandForm.to.trim()) {
      toast('请完整填写标题、起点与终点', 'error');
      return;
    }
    const res = createErrand({
      campusId,
      title: errandForm.title.trim(),
      detail: errandForm.detail.trim(),
      from: errandForm.from.trim(),
      to: errandForm.to.trim(),
      reward: Number(errandForm.reward) || 5,
      deadlineText: errandForm.deadlineText.trim() || '今天内送达',
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setErrandOpen(false);
      setErrandForm({ title: '', detail: '', from: '', to: '', reward: '5', deadlineText: '今天 22:00 前' });
      bump();
    }
  };

  const take = (id: string) => {
    if (requireLogin('抢单需要登录')) return;
    const res = takeErrand(id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const startDelivery = (id: string) => {
    const res = startErrandDelivery(id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const finish = (id: string) => {
    const res = completeErrand(id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  /* ---------- 校内商店 ---------- */
  const updateCartItem = (id: string, delta: number) => {
    setCart((prev) => {
      const next = { ...prev };
      const current = next[id] ?? 0;
      const sku = shopAll.find((s) => s.id === id);
      const max = sku?.stock ?? 0;
      const value = Math.max(0, Math.min(max, current + delta));
      if (value <= 0) delete next[id];
      else next[id] = value;
      return next;
    });
  };

  const openCheckout = () => {
    if (requireLogin('结算需要登录')) return;
    if (!cartRows.length) {
      toast('购物车还是空的', 'error');
      return;
    }
    setCheckoutOpen(true);
  };

  const submitShopOrder = () => {
    if (!cartRows.length) return;
    if (deliverMode === 'dorm' && !/^\d+号楼$/.test(deliverTo)) {
      toast('配送地址请选择纯数字宿舍楼', 'error');
      return;
    }
    let okCount = 0;
    let codes: string[] = [];
    let total = 0;
    const succeededStores: string[] = [];
    Object.entries(cartStoreGroups).forEach(([sid, rows]) => {
      const res = createShopOrder({
        campusId,
        storeId: sid,
        items: rows.map((r) => ({ id: r.sku.id, qty: r.qty })),
        mode: deliverMode,
        address: deliverTo,
      });
      if (res.ok) {
        okCount += 1;
        succeededStores.push(sid);
        total += res.order?.total ?? 0;
        if (res.order?.pickupCode) codes = [...codes, res.order.pickupCode];
      } else {
        toast(res.message, 'error');
      }
    });
    if (okCount > 0) {
      toast(
        deliverMode === 'pickup'
          ? `已生成 ${okCount} 个自提订单 ¥${Math.round(total * 10) / 10}，凭 ${codes.join(' / ')} 取货`
          : `已生成 ${okCount} 个配送订单 ¥${Math.round(total * 10) / 10}，30 分钟内送达 ${deliverTo}`,
        'success',
      );
      /* 仅清空下单成功的店铺商品，失败店铺保留在购物车 */
      setCart((prev) => {
        const next = { ...prev };
        succeededStores.forEach((sid) => {
          (cartStoreGroups[sid] ?? []).forEach((row) => delete next[row.sku.id]);
        });
        return next;
      });
      setCheckoutOpen(false);
      bump();
    }
  };

  return (
    <div className="pb-24">
      <BackHeader
        title="校园集市"
        subtitle={`${CAMPUS_NAME[campusId]} · 二手 / 跑腿 / 商店`}
        onBack={() => navigate(-1)}
        right={
          tab === 'secondhand' ? (
            <button
              onClick={openListing}
              className="flex items-center gap-1 rounded-lg hohai-gradient px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
            >
              <Camera size={12} />
              AI 上架
            </button>
          ) : tab === 'errand' ? (
            <button
              onClick={() => {
                if (requireLogin('发布跑腿需要登录')) return;
                setErrandOpen(true);
              }}
              className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
            >
              <Plus size={12} />
              发布
            </button>
          ) : undefined
        }
      />

      <div className="px-3 pt-2">
        <Segmented<MarketTab> value={tab} onChange={setTab} options={TABS} />

        {tab === 'secondhand' && (
          <div className="mt-2.5">
            <button
              onClick={openListing}
              className="relative w-full overflow-hidden rounded-2xl bg-gradient-to-r from-[#004B97] via-[#0B6FB5] to-[#00A6D6] p-3 text-left text-white shadow-soft active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[12px] font-bold">
                    <Sparkles size={13} />
                    AI 拍照一键上架
                  </div>
                  <p className="mt-1 text-[9.5px] leading-relaxed text-white/85">
                    上传图片或使用示例教材 / 降噪耳机图，自动识别标题、成色与建议售价并直接发布入库。
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    <span className="rounded-full bg-white/18 px-2 py-[2px] text-[8.5px]">双档 Canvas 压缩</span>
                    <span className="rounded-full bg-white/18 px-2 py-[2px] text-[8.5px]">AI 识别成色</span>
                    <span className="rounded-full bg-white/18 px-2 py-[2px] text-[8.5px]">一键发布</span>
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-[10px] font-bold text-hohai-700">
                  立即体验
                </span>
              </div>
            </button>

            <div className="mt-2 flex gap-1.5 overflow-x-auto hide-scrollbar">
              {['', ...MARKET_CATEGORIES].map((c) => (
                <button
                  key={c || 'all'}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'shrink-0 rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                    category === c ? 'bg-hohai-700 text-white' : 'bg-white text-ink-500',
                  )}
                >
                  {c || '全部品类'}
                </button>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto hide-scrollbar">
              <div className="flex shrink-0 overflow-hidden rounded-full bg-white text-[9.5px] shadow-sm">
                <button
                  onClick={() => {
                    setScope('campus');
                    setSelfPick(false);
                  }}
                  className={cn('px-2 py-1 font-medium', scope === 'campus' ? 'bg-hohai-700 text-white' : 'text-ink-500')}
                >
                  本校
                </button>
                <button
                  onClick={() => {
                    setScope('all');
                    setSelfPick(false);
                  }}
                  className={cn('px-2 py-1 font-medium', scope === 'all' ? 'bg-hohai-700 text-white' : 'text-ink-500')}
                >
                  看三校
                </button>
              </div>
              <button
                onClick={toggleCanShip}
                className={cn(
                  'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[9.5px] font-medium',
                  canShipOnly ? 'bg-[#0E9F6E] text-white' : 'bg-white text-ink-500 shadow-sm',
                )}
              >
                <Truck size={10} />
                跨校区可寄
              </button>
              {sameCampus && scope === 'campus' && !canShipOnly && (
                <button
                  onClick={() => {
                    setSelfPick((v) => {
                      if (!v) setBuilding('');
                      return !v;
                    });
                  }}
                  className={cn(
                    'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[9.5px] font-medium',
                    selfPick ? 'bg-hohai-700 text-white' : 'bg-white text-ink-500 shadow-sm',
                  )}
                >
                  <Building2 size={10} />
                  本楼栋自提
                </button>
              )}
              {scope === 'campus' && !canShipOnly && !selfPick && (
                <select
                  value={building}
                  onChange={(e) => setBuilding(e.target.value)}
                  className="shrink-0 rounded-full bg-white px-2 py-1 text-[9.5px] font-medium text-ink-500 shadow-sm"
                >
                  <option value="">全部楼栋</option>
                  {dormBuildings.map((b) => (
                    <option key={b} value={b}>
                      {b}自提
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="mt-1.5 flex items-center justify-between text-[9px] text-ink-400">
              <span>
                {visibleSecondhand.length} 件在售
                {selfPick && sameCampus ? ` · 仅 ${user.dormBuilding} 自提` : ''}
                {canShipOnly ? ' · 支持跨校区邮寄' : ''}
              </span>
              <span>
                {scope === 'campus' ? CAMPUS_NAME[campusId] : '三校区合并'}
                {sameCampus ? '' : ' · 本楼栋筛选已解耦'}
              </span>
            </div>

            {visibleSecondhand.length === 0 ? (
              <div className="mt-2">
                <EmptyState
                  icon={<Camera size={24} />}
                  title="没有符合条件的闲置"
                  desc="换个品类或楼栋试试，也可以点顶部「AI 拍照一键上架」"
                />
              </div>
            ) : (
              <div className="mt-2 columns-2 gap-2 [column-fill:_balance]">
                {visibleSecondhand.map((item, index) => (
                  <div
                    key={item.id}
                    onClick={() => {
                      setDetailId(item.id);
                      setMessageText('');
                      setOfferText('');
                    }}
                    className="mb-2 break-inside-avoid overflow-hidden rounded-2xl bg-white shadow-soft press"
                  >
                    <SafeImage
                      src={item.image}
                      alt={item.title}
                      kind="item"
                      className={cn('w-full', IMAGE_HEIGHTS[index % IMAGE_HEIGHTS.length])}
                      rounded="rounded-none"
                    />
                    <div className="p-2">
                      <div className="line-2 text-[11px] font-semibold leading-snug text-ink-800">{item.title}</div>
                      <div className="mt-1 flex items-baseline gap-1">
                        <span className="text-[13px] font-black text-danger">¥{item.price}</span>
                        {item.originalPrice && (
                          <span className="text-[9px] text-ink-300 line-through">¥{item.originalPrice}</span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {item.condition && (
                          <span className="rounded bg-[#ECFDF5] px-1 py-[1px] text-[8px] font-medium text-[#0E9F6E]">
                            {item.condition}
                          </span>
                        )}
                        {item.canShip && (
                          <span className="rounded bg-[#EAF3FB] px-1 py-[1px] text-[8px] font-medium text-hohai-600">
                            可寄
                          </span>
                        )}
                        {item.messages && item.messages.length > 0 && (
                          <span className="flex items-center gap-0.5 text-[8px] text-ink-400">
                            <MessageCircle size={8} />
                            {item.messages.length}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[8px] text-ink-400">
                        <span className="flex min-w-0 items-center gap-0.5">
                          <Building2 size={8} className="shrink-0" />
                          <span className="truncate">{item.building}</span>
                        </span>
                        {item.campusId !== campusId && (
                          <span className="shrink-0 rounded bg-hohai-50 px-1 text-[7.5px] font-semibold text-hohai-600">
                            {CAMPUS_SHORT[item.campusId]}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {marketOrders.length > 0 && (
              <Card className="mt-2 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-900">
                  <Package size={13} className="text-hohai-600" /> 二手待面交订单
                </div>
                {marketOrders.slice(0, 4).map((order) => (
                  <div key={order.recordId} className="mt-1.5 rounded-xl bg-hohai-50/70 px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-[9.5px] text-ink-600">{order.title}</span>
                      <span className="tnum shrink-0 text-[10px] font-black text-hohai-700">¥{order.price}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[8.5px] text-ink-400">
                      <span className="truncate">
                        卖家 {order.sellerName} · {order.status}
                      </span>
                      <span className="shrink-0">{formatRelative(order.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </Card>
            )}
          </div>
        )}

        {tab === 'errand' && (
          <div className="mt-2.5 space-y-2.5">
            <Card className="border-0 bg-gradient-to-br from-[#004B97] to-[#0B84C0] p-3 text-white shadow-soft">
              <div className="flex items-start justify-between">
                <div>
                  <div className="flex items-center gap-1 text-[10px] text-white/75">
                    <Wallet size={11} /> 我的跑腿钱包
                  </div>
                  <div className="tnum mt-1 text-[22px] font-black leading-none">¥{wallet.balance.toFixed(1)}</div>
                  <div className="mt-1 text-[8.5px] text-white/70">完成确认后赏金自动入账并推送站内通知</div>
                </div>
                <div className="rounded-xl bg-white/15 px-2 py-1.5 text-center">
                  <div className="text-[8px] text-white/70">完成单数</div>
                  <div className="tnum text-[15px] font-black leading-tight">{wallet.entries.length}</div>
                </div>
              </div>
              {wallet.entries.length > 0 && (
                <div className="mt-2 space-y-1">
                  {wallet.entries.slice(0, 2).map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between rounded-lg bg-white/12 px-2 py-1 text-[9px]">
                      <span className="min-w-0 truncate text-white/85">{entry.title}</span>
                      <span className="tnum shrink-0 font-bold text-[#FFE9B8]">+¥{entry.amount.toFixed(1)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { key: 'all', label: '全部订单' },
                  { key: 'mine', label: '我发布的' },
                  { key: 'taken', label: '我接的' },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  onClick={() => setErrandFilter(f.key)}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[10.5px] font-medium',
                    errandFilter === f.key ? 'bg-hohai-700 text-white' : 'bg-white text-ink-500',
                  )}
                >
                  {f.label}
                </button>
              ))}
              <span className="ml-auto text-[9px] text-ink-300">仅 {CAMPUS_NAME[campusId]}</span>
            </div>

            {errandVisible.length === 0 ? (
              <EmptyState icon={<Clock size={24} />} title="本校区暂无跑腿需求" desc="点右上角「发布」，写清起点终点与赏金" />
            ) : (
              errandVisible.map((o) => {
                const meta = ERRAND_STATUS[o.status];
                const isPublisher = o.publisherId === user.id;
                const isTaker = o.takerId === user.id;
                return (
                  <Card key={o.id} className="p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[12.5px] font-bold text-ink-900">{o.title}</div>
                        <p className="mt-1 line-2 text-[10.5px] leading-relaxed text-ink-500">{o.detail}</p>
                      </div>
                      <span className="shrink-0 text-[14px] font-black text-danger">¥{o.reward}</span>
                    </div>

                    <div className="mt-2 flex items-center gap-1 rounded-lg bg-hohai-50 px-2 py-1.5 text-[9.5px] text-ink-500">
                      <MapPin size={10} className="shrink-0 text-hohai-500" />
                      <span className="truncate">{o.from}</span>
                      <ArrowRight size={10} className="shrink-0 text-ink-300" />
                      <span className="truncate">{o.to}</span>
                    </div>

                    <div className="mt-1.5 flex items-center gap-2 text-[9px] text-ink-400">
                      <span className="flex items-center gap-1">
                        <Clock size={10} /> {o.deadlineText}
                      </span>
                      <span className="truncate">
                        {o.publisherName}
                        {isPublisher ? '（我）' : ' 发布'}
                      </span>
                      {o.takerName && <span className="truncate text-hohai-600">接单：{o.takerName}{isTaker ? '（我）' : ''}</span>}
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <Tag color={meta.color} bg={meta.bg} dot={meta.color}>
                        {meta.label}
                      </Tag>
                      <div className="flex items-center gap-1.5">
                        {o.status === 'open' && !isPublisher && (
                          <button
                            onClick={() => take(o.id)}
                            className="rounded-md bg-hohai-700 px-2 py-1 text-[9.5px] font-semibold text-white active:scale-95"
                          >
                            抢单
                          </button>
                        )}
                        {o.status === 'taken' && isTaker && (
                          <button
                            onClick={() => startDelivery(o.id)}
                            className="flex items-center gap-0.5 rounded-md bg-[#5B21B6] px-2 py-1 text-[9.5px] font-semibold text-white active:scale-95"
                          >
                            <Truck size={10} />
                            开始配送
                          </button>
                        )}
                        {o.status === 'delivering' && isPublisher && (
                          <button
                            onClick={() => finish(o.id)}
                            className="flex items-center gap-0.5 rounded-md bg-ok px-2 py-1 text-[9.5px] font-semibold text-white active:scale-95"
                          >
                            <CheckCircle2 size={10} />
                            确认完单
                          </button>
                        )}
                        {o.status === 'delivering' && isTaker && !isPublisher && (
                          <span className="text-[8.5px] text-ink-400">等待发布人确认完单</span>
                        )}
                        {o.status === 'done' && (
                          <span className="flex items-center gap-0.5 text-[9px] font-semibold text-ok">
                            <BadgeCheck size={10} />
                            赏金已入账
                          </span>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        )}

        {tab === 'shop' && (
          <div className="mt-2.5 space-y-2.5 pb-20">
            <div className="grid grid-cols-3 gap-1.5">
              {SHOP_STORES.map((store) => (
                <button
                  key={store.id}
                  onClick={() => {
                    setStoreId(store.id);
                    const nextParams = new URLSearchParams(params);
                    nextParams.set('tab', 'shop');
                    nextParams.set('store', store.id);
                    setParams(nextParams, { replace: true });
                  }}
                  className={cn(
                    'rounded-xl border px-2 py-2 text-left transition',
                    storeId === store.id ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                  )}
                >
                  <span className="flex items-center gap-1 text-[10.5px] font-bold text-ink-800">
                    <Store size={11} style={{ color: store.color }} />
                    {store.name}
                  </span>
                  <span className="mt-0.5 block text-[8px] text-ink-400">{store.desc}</span>
                </button>
              ))}
            </div>

            {shopSkus.length === 0 ? (
              <EmptyState icon={<Store size={24} />} title="该店铺暂无在售商品" desc="换一个店铺看看" />
            ) : (
              <div className="space-y-2">
                {shopSkus.map((sku) => {
                  const qty = cart[sku.id] ?? 0;
                  return (
                    <Card key={sku.id} className="flex gap-2.5 p-2.5">
                      <SafeImage src={sku.image} alt={sku.title} kind="shop" className="h-[64px] w-[64px] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <span className="line-2 text-[11.5px] font-bold leading-snug text-ink-900">{sku.title}</span>
                          <span className="shrink-0 text-[12.5px] font-black text-danger">¥{sku.price}</span>
                        </div>
                        <p className="mt-0.5 truncate text-[9px] text-ink-400">{sku.description}</p>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-[8.5px] text-ink-300">
                            库存 {sku.stock ?? 0} {sku.unit ?? '件'}
                          </span>
                          {qty === 0 ? (
                            <button
                              onClick={() => updateCartItem(sku.id, 1)}
                              disabled={(sku.stock ?? 0) <= 0}
                              className="rounded-md bg-hohai-700 px-2.5 py-1 text-[9.5px] font-semibold text-white active:scale-95 disabled:opacity-40"
                            >
                              加入购物车
                            </button>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => updateCartItem(sku.id, -1)}
                                className="flex h-5 w-5 items-center justify-center rounded-full bg-hohai-50 text-hohai-700"
                              >
                                <Minus size={11} />
                              </button>
                              <span className="tnum w-4 text-center text-[10.5px] font-bold text-ink-800">{qty}</span>
                              <button
                                onClick={() => updateCartItem(sku.id, 1)}
                                className="flex h-5 w-5 items-center justify-center rounded-full bg-hohai-700 text-white"
                              >
                                <Plus size={11} />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}

            {shopOrders.length > 0 && (
              <Card className="p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-900">
                  <Package size={13} className="text-hohai-600" /> 我的商店订单
                </div>
                {shopOrders.slice(0, 3).map((order) => (
                  <div key={order.recordId} className="mt-1.5 rounded-xl bg-hohai-50/70 px-2.5 py-2">
                    <div className="flex items-center justify-between">
                      <span className="truncate text-[9.5px] text-ink-600">
                        {order.storeName} · {order.items.map((i) => `${i.title}×${i.qty}`).join('、')}
                      </span>
                      <span className="tnum shrink-0 text-[10px] font-black text-hohai-700">¥{order.total}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[8.5px] text-ink-400">
                      <span>
                        {order.mode === 'pickup' ? `下课自提 · ${order.pickupCode}` : `配送至 ${order.address}`} · {order.status}
                      </span>
                      <span>{formatRelative(order.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </Card>
            )}

            {cartCount > 0 && (
              <div
                className="fixed inset-x-0 z-[950] w-full px-3"
                style={{ bottom: 'calc(68px + env(safe-area-inset-bottom, 0px))' }}
              >
                <div className="flex items-center gap-2 rounded-2xl border border-hohai-100 bg-white px-3 py-2 shadow-float">
                  <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
                    <ShoppingCart size={16} />
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[8px] font-bold text-white">
                      {cartCount}
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[9px] text-ink-400">{Object.keys(cartStoreGroups).length} 个店铺 · 共 {cartCount} 件</div>
                    <div className="tnum text-[14px] font-black text-danger">¥{cartTotal}</div>
                  </div>
                  <PrimaryButton onClick={openCheckout} className="shrink-0 px-3 py-2 text-[11px]">
                    去结算
                  </PrimaryButton>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 二手详情：留言议价 + 模拟下单 */}
      <Sheet open={!!detail} onClose={() => setDetailId(null)} title={detail?.title ?? '闲置详情'}>
        {detail && (
          <div>
            <SafeImage src={detail.image} alt={detail.title} kind="item" className="h-[190px] w-full" />
            <div className="mt-2 flex items-end justify-between">
              <div>
                <span className="text-[20px] font-black text-danger">¥{detail.price}</span>
                {detail.originalPrice && (
                  <span className="ml-2 text-[10px] text-ink-300 line-through">原价 ¥{detail.originalPrice}</span>
                )}
              </div>
              <Tag>{detail.category ?? '闲置'}</Tag>
            </div>

            <div className="mt-2 flex flex-wrap gap-1">
              {detail.condition && <Tag color="#0E9F6E" bg="#ECFDF5">{detail.condition}</Tag>}
              {detail.canShip ? <Tag color="#0A6CA8" bg="#EAF3FB">跨校区可寄</Tag> : <Tag color="#B45309" bg="#FFF7EC">仅本校区面交</Tag>}
              <Tag color="#51677D" bg="#F1F5F9">{CAMPUS_NAME[detail.campusId]}</Tag>
            </div>

            <p className="mt-2 whitespace-pre-wrap text-[11.5px] leading-relaxed text-ink-700">{detail.description}</p>

            <div className="mt-2 flex items-center gap-1 rounded-lg bg-hohai-50 px-2 py-1.5 text-[9.5px] text-ink-500">
              <Building2 size={10} className="shrink-0 text-hohai-500" />
              <span className="truncate">
                {detail.building} 自提 · 卖家 {detail.sellerName}
              </span>
            </div>

            <div className="mt-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-ink-800">
                <MessageCircle size={12} className="text-hohai-600" /> 留言议价 {detail.messages?.length ?? 0}
              </div>
              {(detail.messages?.length ?? 0) === 0 ? (
                <div className="mt-1.5 rounded-lg bg-hohai-50/70 px-2.5 py-3 text-center text-[10px] text-ink-400">
                  还没有留言，先问问成色与自提时间吧
                </div>
              ) : (
                <div className="mt-1.5 space-y-1.5">
                  {(detail.messages ?? []).map((m) => (
                    <div key={m.id} className="rounded-lg bg-hohai-50/70 px-2.5 py-2">
                      <div className="flex items-center justify-between text-[9px] text-ink-400">
                        <span className="font-semibold text-ink-600">{m.author}</span>
                        <span>{formatRelative(m.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-700">
                        {m.content}
                        {m.offer ? <b className="ml-1 text-danger">（出价 ¥{m.offer}）</b> : null}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <div className="mt-2 flex items-center gap-1.5">
                <input
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className={cn(inputClass, 'flex-1')}
                  placeholder="问问成色 / 约定自提时间"
                />
                <input
                  value={offerText}
                  onChange={(e) => setOfferText(e.target.value)}
                  type="number"
                  className="w-16 rounded-xl border border-hohai-100 bg-hohai-50/60 px-2 py-2.5 text-[11px] text-ink-800"
                  placeholder="出价"
                />
                <button
                  onClick={sendMessage}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-700 text-white active:scale-95"
                >
                  <Send size={14} />
                </button>
              </div>
            </div>

            {detail.sellerId === user.id ? (
              <div className="mt-3 rounded-lg bg-hohai-50 px-3 py-2 text-center text-[10px] text-ink-400">
                这是你发布的闲置，等待同学留言议价
              </div>
            ) : (
              <PrimaryButton className="mt-3 w-full" onClick={() => placeOrder(detail)} icon={<ShoppingCart size={14} />}>
                模拟下单 · 约定{detail.canShip ? '自提或邮寄' : '本楼栋自提'}
              </PrimaryButton>
            )}
          </div>
        )}
      </Sheet>

      {/* AI 拍照一键上架 */}
      <Sheet open={listingOpen} onClose={() => setListingOpen(false)} title="AI 拍照一键上架">
        <div className="space-y-3">
          <button
            onClick={() => listingFileRef.current?.click()}
            className="relative flex h-[132px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-hohai-200 bg-hohai-50/60"
          >
            {preview ? (
              <>
                <img src={preview} alt="商品预览" className="h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-ink-900/60 px-2 py-1 text-[9px] text-white">
                  <Camera size={10} /> 重新拍摄
                </span>
              </>
            ) : (
              <div className="flex flex-col items-center gap-1 text-hohai-500">
                <Camera size={26} />
                <span className="text-[11px] font-semibold">拍照 / 选择商品图片</span>
                <span className="text-[9px] text-ink-400">800px 识别档 + 360px 存储档双档压缩</span>
              </div>
            )}
          </button>
          <input
            ref={listingFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void onPickListingImage(file);
            }}
          />

          <div className="rounded-xl bg-hohai-50/70 p-2">
            <div className="text-[9.5px] font-semibold text-ink-600">没有实拍图？用示例图体验 AI 识别</div>
            <div className="mt-1.5 flex gap-1.5">
              <button
                onClick={() => useSample('textbook')}
                className="flex flex-1 items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 text-left shadow-sm active:scale-[0.98]"
              >
                <SafeImage src={SAMPLE_IMAGES.textbook} alt="示例教材" kind="book" className="h-8 w-8 shrink-0" rounded="rounded-md" />
                <span className="min-w-0 text-[9.5px] font-semibold text-ink-700">示例二手教材</span>
              </button>
              <button
                onClick={() => useSample('headphone')}
                className="flex flex-1 items-center gap-1.5 rounded-lg bg-white px-2 py-1.5 text-left shadow-sm active:scale-[0.98]"
              >
                <SafeImage src={SAMPLE_IMAGES.headphone} alt="示例降噪耳机" kind="item" className="h-8 w-8 shrink-0" rounded="rounded-md" />
                <span className="min-w-0 text-[9.5px] font-semibold text-ink-700">示例降噪耳机图</span>
              </button>
            </div>
          </div>

          <button
            onClick={() => void runAi()}
            disabled={aiLoading}
            className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-hohai-50 py-2 text-[11px] font-semibold text-hohai-700 active:scale-[0.98] disabled:opacity-50"
          >
            <Sparkles size={13} />
            {aiLoading ? 'AI 识别中…' : 'AI 识别并预填标题 / 成色 / 建议售价'}
          </button>

          <Field label="标题">
            <input
              value={listing.title}
              onChange={(e) => setListing({ ...listing, title: e.target.value })}
              className={inputClass}
              placeholder="例如：九成新山地自行车"
            />
          </Field>

          <div className="grid grid-cols-3 gap-2">
            <Field label="建议售价">
              <input
                value={listing.price}
                onChange={(e) => setListing({ ...listing, price: e.target.value })}
                type="number"
                className={inputClass}
                placeholder="¥"
              />
            </Field>
            <Field label="成色">
              <select
                value={listing.condition}
                onChange={(e) => setListing({ ...listing, condition: e.target.value })}
                className={inputClass}
              >
                {ITEM_CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="品类">
              <select
                value={listing.category}
                onChange={(e) => setListing({ ...listing, category: e.target.value })}
                className={inputClass}
              >
                {MARKET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="标签" hint="逗号分隔">
            <input
              value={listing.tags}
              onChange={(e) => setListing({ ...listing, tags: e.target.value })}
              className={inputClass}
              placeholder="教材, 自提"
            />
          </Field>

          <Field label="描述">
            <textarea
              value={listing.description}
              onChange={(e) => setListing({ ...listing, description: e.target.value })}
              rows={3}
              className={cn(inputClass, 'resize-none')}
              placeholder="成色、配件、交易方式"
            />
          </Field>

          <button
            onClick={() => setListing((prev) => ({ ...prev, canShip: !prev.canShip }))}
            className="flex w-full items-center justify-between rounded-xl bg-hohai-50/70 px-3 py-2"
          >
            <span className="flex items-center gap-1.5 text-[10px] font-semibold text-ink-700">
              <Truck size={12} className="text-hohai-600" />
              支持跨校区邮寄
            </span>
            <span className={cn('h-4 w-7 rounded-full p-0.5 transition', listing.canShip ? 'bg-hohai-700' : 'bg-ink-300')}>
              <span className={cn('block h-3 w-3 rounded-full bg-white transition', listing.canShip && 'translate-x-3')} />
            </span>
          </button>

          <PrimaryButton className="w-full" onClick={submitListing} icon={<Camera size={14} />} disabled={aiLoading}>
            确认上架到{CAMPUS_NAME[campusId]}并入库
          </PrimaryButton>
        </div>
      </Sheet>

      {/* 发布跑腿 */}
      <Sheet open={errandOpen} onClose={() => setErrandOpen(false)} title="发布跑腿需求">
        <div className="space-y-3">
          <Field label="标题">
            <input
              value={errandForm.title}
              onChange={(e) => setErrandForm({ ...errandForm, title: e.target.value })}
              className={inputClass}
              placeholder="例如：代取快递 菜鸟驿站 → 7号楼"
            />
          </Field>

          <Field label="详情">
            <textarea
              value={errandForm.detail}
              onChange={(e) => setErrandForm({ ...errandForm, detail: e.target.value })}
              rows={3}
              className={cn(inputClass, 'resize-none')}
              placeholder="包裹数量、取件码是否已发、加价说明"
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <Field label="起点">
              <input
                value={errandForm.from}
                onChange={(e) => setErrandForm({ ...errandForm, from: e.target.value })}
                className={inputClass}
                placeholder="菜鸟驿站（东门）"
              />
            </Field>
            <Field label="终点">
              <input
                value={errandForm.to}
                onChange={(e) => setErrandForm({ ...errandForm, to: e.target.value })}
                className={inputClass}
                placeholder="7号楼"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label="赏金（元）">
              <input
                value={errandForm.reward}
                onChange={(e) => setErrandForm({ ...errandForm, reward: e.target.value })}
                type="number"
                className={inputClass}
              />
            </Field>
            <Field label="截止时间">
              <input
                value={errandForm.deadlineText}
                onChange={(e) => setErrandForm({ ...errandForm, deadlineText: e.target.value })}
                className={inputClass}
              />
            </Field>
          </div>

          <div className="rounded-lg bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-ink-500">
            仅{CAMPUS_NAME[campusId]}同学可见；接单人抢单 → 开始配送 → 完成确认后，赏金自动计入其跑腿钱包并推送站内通知。
          </div>

          <PrimaryButton className="w-full" onClick={submitErrand} icon={<Plus size={14} />}>
            发布跑腿需求
          </PrimaryButton>
        </div>
      </Sheet>

      {/* 校内商店结算 */}
      <Sheet
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="校内商店结算"
        footer={
          <PrimaryButton className="w-full" onClick={submitShopOrder} icon={<ShoppingCart size={14} />}>
            确认下单 ¥{cartTotal}
          </PrimaryButton>
        }
      >
        <div className="space-y-3">
          {Object.entries(cartStoreGroups).map(([sid, rows]) => {
            const store = SHOP_STORES.find((s) => s.id === sid);
            return (
              <div key={sid} className="rounded-xl border border-hohai-100 p-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-ink-800">{store?.name ?? '校内商店'}</span>
                  <span className="tnum text-[11px] font-black text-danger">
                    ¥{Math.round(rows.reduce((s, r) => s + r.sku.price * r.qty, 0) * 10) / 10}
                  </span>
                </div>
                {rows.map((r) => (
                  <div key={r.sku.id} className="mt-1 flex items-center justify-between text-[9.5px] text-ink-500">
                    <span className="min-w-0 truncate">
                      {r.sku.title} × {r.qty}
                    </span>
                    <span className="tnum shrink-0">¥{Math.round(r.sku.price * r.qty * 10) / 10}</span>
                  </div>
                ))}
              </div>
            );
          })}

          <Field label="收货方式">
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDeliverMode('pickup')}
                className={cn(
                  'rounded-xl border px-2 py-2 text-left',
                  deliverMode === 'pickup' ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                )}
              >
                <div className="text-[11px] font-bold text-ink-800">下课自提</div>
                <div className="mt-0.5 text-[8.5px] text-ink-400">到店凭取货码自取</div>
              </button>
              <button
                onClick={() => setDeliverMode('dorm')}
                className={cn(
                  'rounded-xl border px-2 py-2 text-left',
                  deliverMode === 'dorm' ? 'border-hohai-500 bg-hohai-50' : 'border-hohai-100 bg-white',
                )}
              >
                <div className="text-[11px] font-bold text-ink-800">配送至宿舍楼</div>
                <div className="mt-0.5 text-[8.5px] text-ink-400">30 分钟内送达楼下</div>
              </button>
            </div>
          </Field>

          {deliverMode === 'pickup' ? (
            <div className="rounded-xl bg-hohai-50 px-3 py-2 text-[9.5px] leading-relaxed text-ink-500">
              自提点：{SHOP_STORES.find((s) => s.id === Object.keys(cartStoreGroups)[0])?.name ?? '校内商店'}（
              {CAMPUS_NAME[campusId]}）。下单后生成取货码，下课后到店出示即可。
            </div>
          ) : (
            <Field label="配送楼栋" hint="仅纯数字宿舍楼">
              <select value={deliverTo} onChange={(e) => setDeliverTo(e.target.value)} className={inputClass}>
                {dormBuildings.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <div className="rounded-lg bg-[#FFF7EC] px-2.5 py-2 text-[9px] leading-relaxed text-[#B45309]">
            下单会真实扣减库存并写入订单记录；自提单生成取货码，配送单推送站内通知。
          </div>
        </div>
      </Sheet>
    </div>
  );
}
