import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, ChevronRight, FileText, HeartPulse, ImagePlus, MapPin, Phone, Plus, ShieldCheck, Sparkles, ThumbsUp, WashingMachine, X } from 'lucide-react';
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
import { useApp } from '../store/AppProvider';
import { HohaiPattern } from '../components/HohaiPattern';
import { CAMPUS_NAME, cn, compressImage, formatRelative } from '../shared/utils';
import { createProposal, listAllProposals, listProposals, supportProposal } from '../services/dataService';
import { polishText } from '../services/aiClient';
import type { CampusId, ProposalAndRepair, ProposalStatus } from '../shared/types';

type TabKind = 'repair' | 'proposal';

const EXAMPLE_TEXT: Record<TabKind, string> = {
  repair:
    '江宁 3号楼 4 层洗手间靠窗第二个水龙头持续滴水，地面已经积水，夜间滴水声很大，希望本周内安排维修。',
  proposal:
    '考试周图书馆 22:00 闭馆后，很多同学在走廊背书，灯光偏暗且没有座位。建议闭馆后开放一楼大厅作为延时自习区，保留照明与饮水，方便同学复习。',
};

const STATUS_META: Record<ProposalStatus, { label: string; color: string; bg: string }> = {
  submitted: { label: '已提交', color: '#51677D', bg: '#F1F5F9' },
  reviewing: { label: '部门受理中', color: '#B45309', bg: '#FFFBEB' },
  processing: { label: '落地处理中', color: '#0A6CA8', bg: '#EAF3FB' },
  done: { label: '已完成', color: '#0E9F6E', bg: '#ECFDF5' },
};

/** 三校区 24 小时安全守护：校内短号一键拨号，仅展示公开应急信息 */
const SAFETY_GUARD: Record<CampusId, { guard: string; clinic: string; psych: string }> = {
  jiangning: {
    guard: '西门警务室 · 校内短号 8110',
    clinic: '校医院门诊楼（急诊 24h）· 8120',
    psych: '大学生活动中心 3 层 · 8130',
  },
  xikanglu: {
    guard: '主校门警务室 · 校内短号 8110',
    clinic: '校医院门诊楼（急诊 24h）· 8120',
    psych: '闻天馆 1 层心理中心 · 8130',
  },
  changzhou: {
    guard: '南门警务室 · 校内短号 8110',
    clinic: '后勤服务楼校医院（急诊 24h）· 8120',
    psych: '图书馆 2 层心理中心 · 8130',
  },
};

export function RepairProposal() {
  const navigate = useNavigate();
  const { campusId, rev, bump, toast, user, role, showAchievement } = useApp();
  const [tab, setTab] = useState<TabKind>('repair');
  const [scope, setScope] = useState<'campus' | 'all'>('campus');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{ kind: TabKind; location: string; content: string }>({
    kind: 'repair',
    location: '',
    content: '',
  });
  const [images, setImages] = useState<string[]>([]);
  const [polish, setPolish] = useState<{ text: string; tip: string; source: string } | null>(null);
  const [polishing, setPolishing] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const all = useMemo(
    () => (tab === 'proposal' && scope === 'all' ? listAllProposals() : listProposals(campusId)),
    [campusId, rev, tab, scope],
  );
  const list = all.filter((p) => p.kind === tab);
  const doneList = all.filter((p) => p.status === 'done');

  const onFiles = async (files: File[]) => {
    if (!files.length) return;
    const room = 9 - images.length;
    if (room <= 0) {
      toast('最多上传 9 张现场图片', 'info');
      return;
    }
    try {
      const smalls = await Promise.all(files.slice(0, room).map((file) => compressImage(file, 320)));
      setImages((prev) => [...prev, ...smalls].slice(0, 9));
    } catch {
      toast('图片压缩失败，请换一张试试', 'error');
    }
  };

  const onPolish = async () => {
    if (!form.content.trim()) {
      toast('先写下现状或问题，AI 再帮你提炼', 'info');
      return;
    }
    setPolishing(true);
    try {
      const res = await polishText(form.content, form.kind);
      setPolish({ text: res.text, tip: res.tip, source: res.source });
    } catch {
      toast('AI 润色暂时不可用，请稍后重试', 'error');
    } finally {
      setPolishing(false);
    }
  };

  const fillExample = () => {
    setForm((prev) => ({ ...prev, content: EXAMPLE_TEXT[prev.kind] }));
    toast('已填入抱怨示例，可继续修改后让 AI 润色', 'info');
  };

  const onSupport = (id: string) => {
    const res = supportProposal(id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.achievement) showAchievement(res.achievement);
    if (res.ok) bump();
  };

  const submit = () => {
    const content = form.content.trim();
    const location = form.location.trim();
    if (form.kind === 'repair' && !location) {
      toast('报修请填写具体位置，方便师傅上门', 'error');
      return;
    }
    if (!content) {
      toast('请填写具体内容', 'error');
      return;
    }
    const res = createProposal({
      kind: form.kind,
      campusId,
      title: content.replace(/\s+/g, ' ').slice(0, 18),
      content,
      location: location || CAMPUS_NAME[campusId],
      images,
    });
    toast(res.message, res.ok ? 'success' : 'error');
    if (!res.ok) return;
    setOpen(false);
    setForm({ kind: tab, location: '', content: '' });
    setImages([]);
    setPolish(null);
    bump();
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="报修建言"
        subtitle={`${CAMPUS_NAME[campusId]} · 校园共创与极速报修`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={() => {
              if (role === 'guest') {
                toast('请先到「我的」完成统一认证登录', 'error');
                navigate('/profile');
                return;
              }
              setForm({ kind: tab, location: '', content: '' });
              setImages([]);
              setPolish(null);
              setOpen(true);
            }}
            className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10.5px] font-semibold text-white active:scale-95"
          >
            <Plus size={12} />
            提交
          </button>
        }
      />

      <div className="px-3 pt-2">
        <button
          onClick={() => navigate('/dorm-life')}
          className="mb-2 flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm active:scale-[0.99]"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">
            <WashingMachine size={15} />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block text-[11.5px] font-semibold text-ink-800">宿舍自助 IoT</span>
            <span className="block text-[9px] text-ink-400">洗衣机 / 云打印 / 教学楼咖啡，一键直达</span>
          </span>
          <Tag color="#004B97" bg="#EAF3FB">直达</Tag>
          <ChevronRight size={13} className="shrink-0 text-ink-300" />
        </button>

        {/* 三校区 24h 安全守护 */}
        <div className="mb-2 overflow-hidden rounded-xl bg-white shadow-sm">
          <button
            onClick={() => setSafetyOpen((v) => !v)}
            className="flex w-full items-center gap-2 px-3 py-2 active:scale-[0.99]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#BE123C]">
              <ShieldCheck size={15} />
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[11.5px] font-semibold text-ink-800">24h 校园安全守护</span>
              <span className="block truncate text-[9px] text-ink-400">
                {CAMPUS_NAME[campusId]}保卫处 · 校医院急诊 · 心理中心
              </span>
            </span>
            <ChevronRight
              size={13}
              className={cn('shrink-0 text-ink-300 transition-transform', safetyOpen && 'rotate-90')}
            />
          </button>
          {safetyOpen && (
            <div className="space-y-1.5 border-t border-hohai-50 px-3 py-2">
              {[
                { icon: ShieldCheck, label: '保卫处值班', detail: SAFETY_GUARD[campusId].guard, tel: '8110' },
                { icon: HeartPulse, label: '校医院急诊', detail: SAFETY_GUARD[campusId].clinic, tel: '8120' },
                { icon: Phone, label: '心理健康中心', detail: SAFETY_GUARD[campusId].psych, tel: '8130' },
              ].map((row) => (
                <a
                  key={row.label}
                  href={`tel:${row.tel}`}
                  className="flex items-center gap-2 rounded-lg bg-hohai-50/70 px-2 py-1.5 active:scale-[0.99]"
                >
                  <row.icon size={12} className="shrink-0 text-hohai-600" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-semibold text-ink-700">{row.label}</span>
                    <span className="block truncate text-[8.5px] text-ink-400">{row.detail}</span>
                  </span>
                  <span className="shrink-0 rounded-md bg-white px-1.5 py-[3px] text-[8.5px] font-semibold text-hohai-700">
                    拨号
                  </span>
                </a>
              ))}
              <button
                onClick={() => navigate('/campus-map')}
                className="flex w-full items-center justify-center gap-1 rounded-lg bg-white py-1.5 text-[9.5px] font-semibold text-hohai-700 ring-1 ring-hohai-100 active:scale-[0.99]"
              >
                <MapPin size={11} />
                在互动地图查看位置
              </button>
              <p className="text-[8px] leading-relaxed text-ink-300">
                仅展示公开应急信息，紧急情况请优先拨打 110 / 120 并同步联系保卫处。
              </p>
            </div>
          )}
        </div>

        {/* 已落地成果墙 */}
        <div>
          <div className="relative mb-1.5 overflow-hidden rounded-xl bg-hohai-700 px-2.5 py-2 text-white">
            <HohaiPattern color="#FFFFFF" opacity={0.12} />
            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <BadgeCheck size={14} className="text-[#FFD9A8]" />
                <h3 className="text-[12.5px] font-bold">我为师生办实事 · 已落地成果墙</h3>
              </div>
              <span className="text-[9px] text-white/75">{doneList.length} 项落地</span>
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-0.5">
            {doneList.length === 0 ? (
              <div className="w-full rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-4 text-center text-[10px] text-ink-400">
                本校区暂无落地成果，第一条共创可能就来自你
              </div>
            ) : (
              doneList.map((p) => (
                <div
                  key={p.id}
                  className="relative w-[216px] shrink-0 overflow-hidden rounded-2xl border border-white/80 bg-gradient-to-br from-[#FFF9EC] to-white p-2.5 shadow-soft"
                >
                  <img
                    src="./brand-watermark-blue.png"
                    alt=""
                    className="pointer-events-none absolute -bottom-4 -right-4 w-24 select-none opacity-10"
                  />
                  <div className="flex items-center gap-1">
                    <Tag color="#92600A" bg="#FFF3D6">
                      {p.kind === 'repair' ? '报修落地' : '金点子落地'}
                    </Tag>
                    <span className="truncate text-[8px] text-ink-300">{p.location}</span>
                  </div>
                  <div className="mt-1.5 line-2 text-[11.5px] font-bold leading-snug text-ink-900">{p.title}</div>
                  <div className="mt-1.5 rounded-lg bg-white/85 px-2 py-1.5">
                    <div className="text-[8px] font-semibold text-[#92600A]">部门回复摘要</div>
                    <div className="mt-0.5 line-3 text-[9px] leading-relaxed text-ink-500">{p.deptReply}</div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[8.5px] text-ink-400">
                    <span className="flex items-center gap-0.5">
                      <ThumbsUp size={9} /> {p.supports} 人附议
                    </span>
                    <span className="font-semibold text-ok">已完成公示</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <Segmented<TabKind>
          className="mt-3"
          value={tab}
          onChange={(next) => {
            setTab(next);
            if (next === 'repair') setScope('campus');
          }}
          options={[
            { value: 'repair', label: '极速报修', badge: all.filter((p) => p.kind === 'repair').length },
            { value: 'proposal', label: '河海金点子', badge: all.filter((p) => p.kind === 'proposal').length },
          ]}
        />

        {tab === 'proposal' && (
          <div className="mt-2 flex items-center justify-between">
            <span className="text-[9.5px] text-ink-400">
              {scope === 'campus' ? `${CAMPUS_NAME[campusId]} · 河海金点子共创` : '三校共创 · 跨校区附议'}
            </span>
            <div className="flex overflow-hidden rounded-full bg-white text-[9.5px] shadow-sm">
              <button
                onClick={() => setScope('campus')}
                className={cn('px-2.5 py-1 font-medium', scope === 'campus' ? 'bg-hohai-700 text-white' : 'text-ink-500')}
              >
                本校
              </button>
              <button
                onClick={() => setScope('all')}
                className={cn('px-2.5 py-1 font-medium', scope === 'all' ? 'bg-hohai-700 text-white' : 'text-ink-500')}
              >
                看三校
              </button>
            </div>
          </div>
        )}

        <div className="mt-2.5 space-y-2.5">
          {list.length === 0 ? (
            <EmptyState
              icon={<BadgeCheck size={26} />}
              title={tab === 'repair' ? '本校区暂无报修记录' : '本校区暂无共创提案'}
              desc="点右上角「提交」，写下的每一条都会被部门真实受理"
            />
          ) : (
            list.map((item) => (
              <ProposalItem
                key={item.id}
                item={item}
                supported={item.supporters.includes(user.id)}
                onSupport={() => onSupport(item.id)}
              />
            ))
          )}
        </div>

        <div className="mt-4 rounded-xl bg-white/70 px-3 py-2.5 text-[9.5px] leading-relaxed text-ink-500">
          <b className="text-hohai-700">积分说明</b>：联名附议 <b className="text-hohai-700">+5 浪花</b>（每条提案限一次）；共创提案经部门落地并在成果墙公示后 <b className="text-hohai-700">+15 浪花</b>。
          同一问题请优先附议已有提案，重复提交不计分。
        </div>
      </div>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="报修建言"
        footer={
          <PrimaryButton className="w-full" onClick={submit} icon={<Plus size={14} />}>
            提交{form.kind === 'repair' ? '报修' : '共创建议'}
          </PrimaryButton>
        }
      >
        <div className="space-y-3">
          <Segmented<TabKind>
            value={form.kind}
            onChange={(kind) => setForm({ ...form, kind })}
            options={[
              { value: 'repair', label: '报修' },
              { value: 'proposal', label: '建议' },
            ]}
          />

          <Field label="位置" hint={form.kind === 'repair' ? '必填 · 精确到楼层与位置' : '选填 · 默认本校区'}>
            <input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className={inputClass}
              placeholder={form.kind === 'repair' ? '例如：江宁 7号楼 4 层洗手间' : '例如：江宁图书馆 1 楼自习区'}
            />
          </Field>

          <Field label="内容" hint={`${form.content.length}/300`}>
            <textarea
              maxLength={300}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className={cn(inputClass, 'min-h-[92px] resize-none leading-relaxed')}
              placeholder={
                form.kind === 'repair'
                  ? '描述现象、持续时间与期望处理时间，例如：靠窗第二个水龙头持续滴水，地面已积水。'
                  : '描述现状、影响面与你的建议方案，例如：考试周图书馆 22:00 闭馆，同学在走廊背书。'
              }
            />
          </Field>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={fillExample}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#FDE68A] bg-[#FFF7EC] py-2 text-[10.5px] font-semibold text-[#B45309] active:scale-[0.99]"
            >
              <FileText size={12} />
              一键填入抱怨示例
            </button>
            <button
              onClick={onPolish}
              disabled={polishing}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-hohai-100 bg-hohai-50 py-2 text-[10.5px] font-semibold text-hohai-700 active:scale-[0.99] disabled:opacity-60"
            >
              <Sparkles size={12} />
              {polishing ? 'AI 提炼中…' : 'AI 建言润色'}
            </button>
          </div>

          {polish && (
            <div className="rounded-xl border border-hohai-100 bg-hohai-50/70 p-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[10px] font-bold text-hohai-700">
                  <Sparkles size={11} /> AI 润色结果
                </span>
                <span className="rounded-full bg-white px-1.5 py-[1px] text-[8px] text-ink-400">AI 润色</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[10.5px] leading-relaxed text-ink-600">{polish.text}</p>
              <p className="mt-1.5 text-[8.5px] font-medium text-[#92600A]">
                秉承「实事求是」校训 · AI 已为您提炼客观建议
              </p>
              {polish.tip && <p className="mt-0.5 text-[8.5px] leading-relaxed text-ink-400">{polish.tip}</p>}
              <button
                onClick={() => {
                  setForm((prev) => ({ ...prev, content: polish.text }));
                  toast('已替换正文，可继续微调后提交', 'success');
                }}
                className="mt-2 w-full rounded-lg bg-hohai-700 py-1.5 text-[10px] font-semibold text-white active:scale-[0.99]"
              >
                一键替换正文
              </button>
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-ink-600">现场图片</span>
              <span className="text-[10px] text-ink-400">{images.length}/9 · 自动压缩至 320px</span>
            </div>
            <div className="flex gap-2">
              {images.map((src, i) => (
                <div key={`${i}-${src.slice(-8)}`} className="relative h-16 w-16 overflow-hidden rounded-lg border border-hohai-100">
                  <img src={src} alt={`现场图 ${i + 1}`} className="h-full w-full object-cover" />
                  <button
                    onClick={() => setImages((prev) => prev.filter((_, idx) => idx !== i))}
                    className="absolute right-0 top-0 rounded-bl-md bg-ink-900/60 p-0.5 text-white"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
              {images.length < 9 && (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="flex h-16 w-16 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-hohai-200 bg-hohai-50/60 text-hohai-500"
                >
                  <ImagePlus size={16} />
                  <span className="text-[8px]">上传</span>
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void onFiles(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
          </div>

          <p className="text-[8.5px] leading-relaxed text-ink-300">
            提交后进入部门受理队列，1-3 个工作日内答复；进度会在卡片四步进度条中实时更新。
          </p>
        </div>
      </Sheet>
    </div>
  );
}

function ProposalItem({
  item,
  supported,
  onSupport,
}: {
  item: ProposalAndRepair;
  supported: boolean;
  onSupport: () => void;
}) {
  const meta = STATUS_META[item.status];
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0 flex-1">
          <div className="line-2 text-[12.5px] font-bold leading-snug text-ink-900">{item.title}</div>
          <div className="mt-0.5 text-[8.5px] text-ink-300">
            {item.authorName} · {formatRelative(item.createdAt)}
          </div>
        </div>
        <Tag color={meta.color} bg={meta.bg}>{meta.label}</Tag>
      </div>

      {item.kind === 'repair' ? (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-hohai-50/70 px-2 py-1 text-[9px] text-ink-500">
          <MapPin size={9} className="shrink-0 text-hohai-500" />
          <span className="truncate">{item.location}</span>
          <span className="ml-auto shrink-0 text-[8.5px] text-ink-400">
            维修状态 · <b style={{ color: meta.color }}>{meta.label}</b>
          </span>
        </div>
      ) : (
        <p className="mt-1.5 line-2 text-[10px] leading-relaxed text-ink-500">{item.content}</p>
      )}

      <div className="mt-2.5">
        <div className="flex items-start">
          {item.timeline.map((step, i) => (
            <div key={step.key} className="relative flex flex-1 flex-col items-center">
              {i > 0 && (
                <span
                  className={cn(
                    'absolute left-[-50%] top-[6px] h-[2px] w-full',
                    item.timeline[i - 1].done ? 'bg-hohai-300' : 'bg-hohai-100',
                  )}
                />
              )}
              <span
                className={cn(
                  'relative z-10 flex h-[14px] w-[14px] items-center justify-center rounded-full border-2 text-[7px] font-bold',
                  step.done
                    ? 'border-hohai-600 bg-hohai-700 text-white'
                    : 'border-hohai-200 bg-white text-ink-300',
                )}
              >
                {step.done ? '✓' : i + 1}
              </span>
              <span
                className={cn(
                  'mt-1 whitespace-nowrap text-[8px] leading-none',
                  step.done ? 'font-semibold text-hohai-700' : 'text-ink-300',
                )}
              >
                {step.label}
              </span>
              <span className="mt-0.5 h-[10px] text-[7px] leading-none text-ink-300">{step.time ?? ''}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-1.5 rounded-lg bg-[#FFF9EC] px-2 py-1.5">
        <div className="text-[8.5px] font-semibold text-[#92600A]">部门坦诚说明</div>
        <div className="mt-0.5 text-[9.5px] leading-relaxed text-ink-600">{item.deptReply}</div>
      </div>

      <div className="mt-2 flex items-center justify-between">
        <span className="flex items-center gap-1 text-[9.5px] text-ink-400">
          <ThumbsUp size={11} /> {item.supports} 人联名附议
        </span>
        <button
          onClick={onSupport}
          disabled={supported}
          className={cn(
            'rounded-lg px-2.5 py-1 text-[10px] font-semibold active:scale-95',
            supported ? 'bg-hohai-50 text-ink-300' : 'bg-hohai-700 text-white',
          )}
        >
          {supported ? '已联名附议' : '+1 联名附议'}
        </button>
      </div>
    </Card>
  );
}
