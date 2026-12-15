import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  BellRing,
  Camera,
  ChefHat,
  Flame,
  ImagePlus,
  Plus,
  RefreshCw,
  Sparkles,
  TimerReset,
  Upload,
} from 'lucide-react';
import { BackHeader, Card, Field, PrimaryButton, Sheet, Tag, inputClass } from '../components/ui';
import { SafeImage } from '../components/SafeImage';
import { useApp } from '../store/AppProvider';
import { CAMPUS_NAME, cn, compressImage } from '../shared/utils';
import { DISH_CATEGORY_LABEL, DISH_STATUS_META, MAX_DAILY_POINTS, REPORT_COOLDOWN_MIN } from '../shared/constants';
import {
  currentUser,
  getTodayPoints,
  judgeResetCooldown,
  listCanteens,
  listDishes,
  publishDish,
  pushDish,
  reportDishStatus,
  toggleDishSubscription,
} from '../services/dataService';
import { recognizeFood } from '../services/aiClient';
import type { DailyDish, DishCategory, DishStatus } from '../shared/types';

const CATEGORY_ORDER: DishCategory[] = ['meat', 'veg', 'staple', 'soup'];
const STATUS_OPTIONS: DishStatus[] = ['fresh', 'low', 'soldout', 'enough'];

/** 内置示例菜图：无相机环境也可完整体验拍照上新 */
const SAMPLE_DISHES: { name: string; category: DishCategory; price: string; url: string }[] = [
  {
    name: '金汤肥牛',
    category: 'meat',
    price: '16',
    url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=480&q=60',
  },
  {
    name: '番茄鸡蛋面',
    category: 'staple',
    price: '9',
    url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=480&q=60',
  },
];

export function SelfSelect() {
  const navigate = useNavigate();
  const { campusId, rev, bump, role, toast, showAchievement, setAiOpen } = useApp();
  const canteens = useMemo(() => listCanteens(campusId), [campusId, rev]);
  const [activeId, setActiveId] = useState(canteens[0]?.id ?? '');
  const currentCanteenId = canteens.some((c) => c.id === activeId) ? activeId : canteens[0]?.id ?? '';
  const dishes = useMemo(() => listDishes(campusId, currentCanteenId || undefined), [campusId, currentCanteenId, rev]);
  const [statusTarget, setStatusTarget] = useState<DailyDish | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'meat' as DishCategory, price: '12' });
  const [preview, setPreview] = useState('');
  const [storageImg, setStorageImg] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const reqSeqRef = useRef(0);
  const user = currentUser();
  const today = getTodayPoints();

  /* 游客写操作前置拦截：打开抽屉前先完成认证，避免填完表单才报错 */
  const guardGuest = (): boolean => {
    if (role !== 'guest') return false;
    toast('请先到「我的」完成统一认证登录', 'error');
    navigate('/profile');
    return true;
  };

  const viewCanteen = canteens.find((c) => c.id === currentCanteenId) ?? canteens[0];

  const onFile = async (file?: File) => {
    if (!file) return;
    const seq = reqSeqRef.current + 1;
    reqSeqRef.current = seq;
    try {
      const [big, small] = await Promise.all([compressImage(file, 800, 0.8), compressImage(file, 360, 0.7)]);
      if (seq !== reqSeqRef.current) return;
      setPreview(big);
      setStorageImg(small);
      setAiLoading(true);
      const rec = await recognizeFood(big);
      if (seq !== reqSeqRef.current) return;
      if (rec.source === 'local') {
        setForm((f) => ({ ...f, name: '' }));
        toast('当前离线未启用云端识图，请手动填写菜名或选用下方示例菜图', 'info');
        return;
      }
      setForm({ name: rec.name, category: rec.category, price: String(rec.price) });
      toast(`AI 已识别：${rec.name}`, 'success');
    } catch {
      if (seq === reqSeqRef.current) toast('图片处理失败，请重试', 'error');
    } finally {
      if (seq === reqSeqRef.current) setAiLoading(false);
    }
  };

  const submitPublish = () => {
    if (!form.name.trim()) {
      toast('请填写菜名', 'error');
      return;
    }
    if (!storageImg) {
      toast('上新必须附带菜品实拍图，请拍照或选择示例菜图', 'error');
      return;
    }
    const res = publishDish({
      canteenId: currentCanteenId,
      name: form.name.trim(),
      category: form.category,
      price: Number(form.price) || 10,
      image: storageImg,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      if (res.achievement) showAchievement(res.achievement);
      setPublishOpen(false);
      setForm({ name: '', category: 'meat', price: '12' });
      setPreview('');
      setStorageImg('');
      bump();
    }
  };

  const submitStatus = (status: DishStatus) => {
    if (!statusTarget) return;
    const res = reportDishStatus(statusTarget.id, status);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.achievement) showAchievement(res.achievement);
    if (res.ok) bump();
    setStatusTarget(null);
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="自选菜牌"
        subtitle={`${CAMPUS_NAME[campusId]} · 实时出炉情报`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={() => {
              if (guardGuest()) return;
              setPublishOpen(true);
            }}
            className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
          >
            <Plus size={12} />
            上新
          </button>
        }
      />

      <div className="px-3 pt-2">
        <div className="flex gap-1.5 overflow-x-auto hide-scrollbar">
          {canteens.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveId(c.id)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium transition',
                c.id === currentCanteenId ? 'bg-hohai-700 text-white shadow-sm' : 'bg-white text-ink-500 shadow-sm',
              )}
            >
              {c.name}
            </button>
          ))}
        </div>

        <Card className="mt-2.5 flex items-center gap-2 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7EC] text-[#B45309]">
            <Flame size={17} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-ink-800">今日浪花 {today}/{MAX_DAILY_POINTS}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-hohai-100">
              <div className="h-full rounded-full bg-gradient-to-r from-hohai-700 to-hohai-400" style={{ width: `${Math.min(100, (today / MAX_DAILY_POINTS) * 100)}%` }} />
            </div>
          </div>
          <button
            onClick={() => {
              toast(judgeResetCooldown(), 'info');
            }}
            className="flex shrink-0 items-center gap-1 rounded-md border border-dashed border-hohai-200 px-1.5 py-1 text-[8.5px] font-semibold text-hohai-600"
          >
            <TimerReset size={10} />
            评委重置冷却
          </button>
        </Card>

        <div className="mt-2 rounded-xl bg-hohai-50 px-3 py-2 text-[9.5px] leading-relaxed text-ink-500">
          上报状态 <b className="text-hohai-700">+5</b>（同菜 {REPORT_COOLDOWN_MIN} 分钟冷却，日上限 50 分）；拍图新菜 <b className="text-hohai-700">+10</b>、首播 <b className="text-hohai-700">+20</b>。
          点铃铛订阅本命菜，后勤师傅推送后会定向通知你并置顶推荐。
        </div>

        {!viewCanteen ? (
          <div className="py-10 text-center text-[12px] text-ink-400">本校区暂无菜牌数据</div>
        ) : (
          CATEGORY_ORDER.map((cat) => {
            const list = dishes.filter((d) => d.category === cat);
            if (!list.length) return null;
            return (
              <div key={cat} className="mt-4">
                <div className="mb-1.5 flex items-center gap-1.5 px-1">
                  <span className="h-3 w-1 rounded-full bg-hohai-500" />
                  <h3 className="text-[13px] font-bold text-ink-900">{DISH_CATEGORY_LABEL[cat]}</h3>
                  <span className="text-[9px] text-ink-300">{list.length} 道</span>
                </div>
                <div className="space-y-2">
                  {list.map((dish) => {
                    const subscribed = dish.subscribers.includes(user.id);
                    const meta = DISH_STATUS_META[dish.status];
                    const boosted = dish.boostUntil && new Date(dish.boostUntil).getTime() > Date.now();
                    return (
                      <Card key={dish.id} className={cn('p-2.5', boosted && 'ring-1 ring-[#F3D19B]')}>
                        {boosted && (
                          <div className="mb-1.5 flex items-center gap-1 rounded-md bg-[#FFF7E6] px-1.5 py-0.5 text-[8.5px] font-semibold text-[#92600A]">
                            <ChefHat size={9} /> 后勤师傅刚推送 · 本命菜置顶推荐
                          </div>
                        )}
                        <div className="flex gap-2.5">
                          <SafeImage src={dish.image} alt={dish.name} kind="food" className="h-[62px] w-[62px] shrink-0" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-[12.5px] font-bold text-ink-900">{dish.name}</span>
                              <Tag color={meta.color} bg={meta.bg}>{meta.label}</Tag>
                            </div>
                            <div className="mt-1 flex items-baseline gap-2">
                              <span className="text-[13px] font-black text-danger">¥{dish.price}</span>
                              <span className="text-[8.5px] text-ink-300">热度 {dish.heat}</span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <button
                                onClick={() => {
                                  const res = toggleDishSubscription(dish.id);
                                  toast(res.message, res.ok ? 'success' : 'error');
                                  if (res.ok) bump();
                                }}
                                className={cn(
                                  'flex items-center gap-1 rounded-md px-1.5 py-1 text-[9px] font-semibold',
                                  subscribed ? 'bg-[#FFF1F2] text-danger' : 'bg-hohai-50 text-hohai-600',
                                )}
                              >
                                {subscribed ? <BellRing size={10} /> : <Bell size={10} />}
                                {subscribed ? '已订阅' : '订阅'}
                              </button>
                              <button
                                onClick={() => setStatusTarget(dish)}
                                className="rounded-md bg-hohai-50 px-1.5 py-1 text-[9px] font-semibold text-hohai-600"
                              >
                                上报状态 +5
                              </button>
                              {role === 'staff' && (
                                <button
                                  onClick={() => {
                                    const res = pushDish(dish.id);
                                    toast(res.message, res.ok ? 'success' : 'error');
                                    if (res.ok) bump();
                                  }}
                                  className="rounded-md bg-[#FFF7EC] px-1.5 py-1 text-[9px] font-semibold text-[#B45309]"
                                >
                                  推送热菜
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}

        <button
          onClick={() => setAiOpen(true)}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl border border-hohai-100 bg-white py-2.5 text-[11px] font-semibold text-hohai-700 shadow-sm"
        >
          <Sparkles size={13} />
          让 AI 帮我搭配一顿（荤素 + 主食 + 汤）
        </button>
      </div>

      <Sheet open={!!statusTarget} onClose={() => setStatusTarget(null)} title={`上报「${statusTarget?.name ?? ''}」状态`}>
        <p className="mb-2 text-[10px] text-ink-400">请按现场真实情况上报，帮助同学少走一趟。成功 +5 浪花。</p>
        <div className="grid grid-cols-2 gap-2">
          {STATUS_OPTIONS.map((s) => {
            const meta = DISH_STATUS_META[s];
            return (
              <button
                key={s}
                onClick={() => submitStatus(s)}
                className="rounded-xl border border-hohai-100 py-3 text-[11.5px] font-semibold"
                style={{ background: meta.bg, color: meta.color }}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </Sheet>

      <Sheet open={publishOpen} onClose={() => setPublishOpen(false)} title="AI 拍照一键上新">
        <div className="space-y-3">
          <button
            onClick={() => fileRef.current?.click()}
            className="relative flex h-[132px] w-full items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-hohai-200 bg-hohai-50/60"
          >
            {preview ? (
              <>
                <img src={preview} alt="预览" className="h-full w-full object-cover" />
                <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-ink-900/60 px-2 py-1 text-[9px] text-white">
                  <RefreshCw size={10} /> 重新选择
                </span>
                {aiLoading && (
                  <span className="absolute inset-0 flex items-center justify-center bg-white/60 text-[11px] font-semibold text-hohai-700">
                    AI 识别中…
                  </span>
                )}
              </>
            ) : (
              <div className="flex flex-col items-center gap-1 text-hohai-500">
                <Camera size={26} />
                <span className="text-[11px] font-semibold">拍照 / 选择菜品图片</span>
                <span className="text-[9px] text-ink-400">AI 自动识别菜名、分类与参考价</span>
              </div>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />

          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[9px] text-ink-400">示例菜图</span>
            {SAMPLE_DISHES.map((sample) => (
              <button
                key={sample.name}
                onClick={() => {
                  setPreview(sample.url);
                  setStorageImg(sample.url);
                  setForm({ name: sample.name, category: sample.category, price: sample.price });
                  toast(`已载入示例菜图：${sample.name}`, 'info');
                }}
                className="relative h-12 w-12 overflow-hidden rounded-lg border border-hohai-100 active:scale-95"
              >
                <img src={sample.url} alt={sample.name} className="h-full w-full object-cover" />
                <span className="absolute inset-x-0 bottom-0 bg-ink-900/55 py-[1px] text-center text-[7px] text-white">
                  {sample.name}
                </span>
              </button>
            ))}
          </div>

          <Field label="菜名">
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} placeholder="例如：金汤肥牛" />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="分类">
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as DishCategory })}
                className={inputClass}
              >
                {CATEGORY_ORDER.map((c) => (
                  <option key={c} value={c}>{DISH_CATEGORY_LABEL[c]}</option>
                ))}
              </select>
            </Field>
            <Field label="价格（元）">
              <input
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                type="number"
                className={inputClass}
              />
            </Field>
          </div>
          <div className="rounded-lg bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-ink-500">
            <ImagePlus size={10} className="mr-1 inline" />
            上传后自动优化图片，识别更快、展示更清晰。新菜 +10，首播 +20。
          </div>
          <PrimaryButton className="w-full" onClick={submitPublish} icon={<Upload size={14} />} disabled={aiLoading}>
            确认上架到「{viewCanteen?.name}」
          </PrimaryButton>
        </div>
      </Sheet>
    </div>
  );
}
