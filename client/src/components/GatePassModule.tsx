import { useEffect, useMemo, useState } from 'react';
import { Car, Check, Copy, Footprints, ShieldCheck } from 'lucide-react';
import { Card, Field, PrimaryButton, Sheet, Tag, inputClass } from './ui';
import { HohaiPattern } from './HohaiPattern';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS } from '../shared/constants';
import { CAMPUS_NAME, CAMPUS_SHORT, cn, formatRelative, localToday } from '../shared/utils';
import {
  GATE_REJECT_REASONS,
  approveGatePass,
  createGatePass,
  listMyGatePasses,
  listStaffGatePasses,
  rejectGatePass,
} from '../services/dataService';
import type { CampusId, GatePass, VisitType } from '../shared/types';

const VISIT_TYPES: { value: VisitType; icon: typeof Car; plate: string }[] = [
  { value: '亲友步行入校', icon: Footprints, plate: '' },
  { value: '燃油车', icon: Car, plate: '苏A·12345' },
  { value: '新能源绿牌', icon: Car, plate: '苏A·D12345' },
];

const REASONS = ['家长搬运行李', '亲友探访', '学术交流'];
const SLOTS = ['08:00-12:00', '12:00-18:00', '18:00-22:00'];

const STATUS_META: Record<GatePass['status'], { color: string; bg: string }> = {
  待审批: { color: '#B45309', bg: '#FFFBEB' },
  已批准: { color: '#0E6F5C', bg: '#ECFDF5' },
  已驳回: { color: '#BE123C', bg: '#FFF1F2' },
};

function today(): string {
  return localToday();
}

/** 剪贴板不可用时用 execCommand 兜底 */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* 继续降级 */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

function passText(p: GatePass): string {
  return `河海大学临时通行凭证\n${p.name}（${p.visitType}${p.plate ? ` ${p.plate}` : ''}）\n${CAMPUS_NAME[p.campusId]} · ${p.date} ${p.slot}\n凭证码：${p.code ?? '待审批'}\n请向门岗出示凭证与本人证件。`;
}

/** 入校报备填报表单：默认校区跟随当前浏览校区 */
export function GatePassSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { campusId, bump, toast } = useApp();
  const [campus, setCampus] = useState<CampusId>(campusId);
  const [visitType, setVisitType] = useState<VisitType>('亲友步行入校');
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [date, setDate] = useState(today());
  const [slot, setSlot] = useState(SLOTS[0]);

  useEffect(() => {
    if (open) {
      setCampus(campusId);
      setDate(today());
    }
  }, [open, campusId]);

  const submit = () => {
    const res = createGatePass({ campusId: campus, visitType, name, plate, reason, date, slot });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      bump();
      setName('');
      setPlate('');
      setVisitType('亲友步行入校');
      onClose();
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="亲友 / 车辆入校报备"
      footer={
        <PrimaryButton className="w-full" icon={<ShieldCheck size={13} />} onClick={submit}>
          提交报备
        </PrimaryButton>
      }
    >
      <div className="space-y-2.5">
        <Field label="入校校区">
          <div className="flex gap-1.5">
            {CAMPUS_TABS.map((c) => (
              <button
                key={c.id}
                onClick={() => setCampus(c.id)}
                className={cn(
                  'flex-1 rounded-lg py-1.5 text-[10px] font-semibold active:scale-95',
                  campus === c.id ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                )}
              >
                {c.short}
              </button>
            ))}
          </div>
        </Field>

        <Field label="来访类型">
          <div className="grid grid-cols-3 gap-1.5">
            {VISIT_TYPES.map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.value}
                  onClick={() => setVisitType(v.value)}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-xl border py-2 text-[9px] font-semibold active:scale-95',
                    visitType === v.value
                      ? 'border-hohai-300 bg-hohai-50 text-hohai-700'
                      : 'border-hohai-100 bg-white text-ink-500',
                  )}
                >
                  <Icon size={14} />
                  {v.value}
                </button>
              );
            })}
          </div>
        </Field>

        <Field label="访客姓名">
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="例如：海宝家长" />
        </Field>

        {visitType !== '亲友步行入校' && (
          <Field label="车牌号" hint="新能源请填写绿牌">
            <div className="flex gap-1.5">
              <input
                value={plate}
                onChange={(e) => setPlate(e.target.value)}
                className={inputClass}
                placeholder="苏A·D12345"
              />
              <button
                onClick={() => setPlate(visitType === '新能源绿牌' ? '苏A·D12345' : '苏A·12345')}
                className="shrink-0 rounded-lg bg-hohai-50 px-2 text-[9px] font-semibold text-hohai-700 active:scale-95"
              >
                快捷填充
              </button>
            </div>
          </Field>
        )}

        <Field label="来访事由">
          <div className="flex flex-wrap gap-1.5">
            {REASONS.map((r) => (
              <button
                key={r}
                onClick={() => setReason(r)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-[9.5px] font-medium active:scale-95',
                  reason === r ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="入校日期">
            <input type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
          </Field>
          <Field label="入校时段">
            <select value={slot} onChange={(e) => setSlot(e.target.value)} className={inputClass}>
              {SLOTS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </Field>
        </div>
        <p className="text-[8.5px] leading-relaxed text-ink-300">
          提交后由保卫处与后勤工作台审批，批准后会收到站内通知与临时通行凭证。
        </p>
      </div>
    </Sheet>
  );
}

/** 我的入校报备 + 临时通行凭证（按当前浏览校区过滤） */
export function GatePassCenter({ compact = false, autoOpen = false }: { compact?: boolean; autoOpen?: boolean }) {
  const { campusId, rev, toast } = useApp();
  const passes = useMemo(() => listMyGatePasses(campusId), [rev, campusId]);
  const [sheetOpen, setSheetOpen] = useState(autoOpen);
  const [manualText, setManualText] = useState('');

  const copy = async (p: GatePass) => {
    const text = passText(p);
    const ok = await copyText(text);
    if (ok) {
      setManualText('');
      toast('凭证信息已复制，可直接发给家长', 'success');
    } else {
      setManualText(text);
      toast('请长按下方文本全选复制', 'info');
    }
  };

  return (
    <>
      <Card className="p-3">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FB] text-[#0A6CA8]">
            <ShieldCheck size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] font-bold text-ink-900">车辆 / 亲友入校报备</div>
            <div className="mt-0.5 text-[8.5px] text-ink-400">保卫处审批 · 通过后生成临时通行凭证</div>
          </div>
          <button
            onClick={() => setSheetOpen(true)}
            className="shrink-0 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[9.5px] font-semibold text-white active:scale-95"
          >
            去报备
          </button>
        </div>

        {!compact && passes.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {passes.slice(0, 3).map((p) => {
              const meta = STATUS_META[p.status];
              const expired = p.date < localToday();
              const approved = p.status === '已批准' && !expired;
              return (
                <div key={p.recordId} className="rounded-xl border border-hohai-100 px-2.5 py-2">
                  <div className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-800">
                      {p.name} · {p.visitType}
                      {p.plate ? ` · ${p.plate}` : ''}
                    </span>
                    <Tag color="#0A6CA8" bg="#EAF3FB">
                      {CAMPUS_SHORT[p.campusId]}
                    </Tag>
                    <Tag color={expired ? '#51677D' : meta.color} bg={expired ? '#F1F5F9' : meta.bg}>
                      {expired ? '已过期' : p.status}
                    </Tag>
                  </div>
                  <div className="mt-0.5 text-[8.5px] text-ink-400">
                    {p.date} {p.slot} · {formatRelative(p.createdAt)}
                  </div>
                  {approved ? (
                    <div className="relative mt-1.5 overflow-hidden rounded-xl bg-gradient-to-br from-[#023a6f] to-[#00589f] px-2.5 py-2 text-white">
                      <HohaiPattern color="#FFFFFF" opacity={0.12} size={40} />
                      <img
                        src="./brand-watermark-blue.png"
                        alt=""
                        className="pointer-events-none absolute -bottom-4 -right-3 z-0 w-24 select-none opacity-10"
                      />
                      <div className="relative flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[8px] tracking-[0.18em] text-white/60">HOHAI TEMP PASS · 1915</div>
                          <div className="tnum mt-0.5 text-[13px] font-black tracking-[0.1em] text-[#FFE3A6]">{p.code}</div>
                        </div>
                        <button
                          onClick={() => {
                            void copy(p);
                          }}
                          className="flex shrink-0 items-center gap-1 rounded-lg bg-white/18 px-2 py-1 text-[8.5px] font-semibold text-white active:scale-95"
                        >
                          <Copy size={10} />
                          复制分享
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-1 text-[8.5px] leading-relaxed text-ink-400">
                      {expired ? '该报备已过期，如需入校请重新提交报备' : p.note}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {manualText && (
          <textarea
            readOnly
            value={manualText}
            onFocus={(e) => e.currentTarget.select()}
            onClick={(e) => e.currentTarget.select()}
            rows={4}
            className="mt-2 w-full resize-none rounded-lg border border-hohai-100 bg-hohai-50/60 px-2 py-1.5 text-[9px] leading-relaxed text-ink-600"
          />
        )}
      </Card>
      <GatePassSheet open={sheetOpen} onClose={() => setSheetOpen(false)} />
    </>
  );
}

/** 后勤工作台：待审批 + 历史记录 */
export function GatePassApproval({ campusId }: { campusId: CampusId }) {
  const { rev, bump, toast } = useApp();
  const passes = useMemo(() => listStaffGatePasses(campusId), [rev, campusId]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const pending = passes.filter((p) => p.status === '待审批');
  const history = passes.filter((p) => p.status !== '待审批').slice(0, 5);

  const act = (recordId: string, approve: boolean) => {
    const res = approve
      ? approveGatePass(recordId)
      : rejectGatePass(recordId, reasons[recordId] ?? GATE_REJECT_REASONS[0]);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <div className="space-y-2">
      {pending.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-3 text-center text-[9.5px] text-ink-400">
          暂无待审批入校报备
        </div>
      ) : (
        pending.map((p) => (
          <Card key={p.recordId} className="p-2.5">
            <div className="flex items-center gap-1.5">
              <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink-900">
                {p.name} · {p.visitType}
              </span>
              <Tag color={STATUS_META[p.status].color} bg={STATUS_META[p.status].bg}>
                {p.status}
              </Tag>
            </div>
            <div className="mt-0.5 truncate text-[9px] text-ink-400">
              {p.applicantName} · {CAMPUS_NAME[p.campusId]} · {p.date} {p.slot}
            </div>
            <div className="mt-0.5 text-[9px] text-ink-500">
              {p.reason}
              {p.plate ? ` · 车牌 ${p.plate}` : ''}
            </div>
            <div className="mt-1.5 flex gap-1.5">
              <button
                onClick={() => act(p.recordId, true)}
                className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#0E9F6E] py-1.5 text-[10px] font-bold text-white active:scale-[0.98]"
              >
                <Check size={11} />
                一键批准
              </button>
              <select
                value={reasons[p.recordId] ?? GATE_REJECT_REASONS[0]}
                onChange={(e) => setReasons((prev) => ({ ...prev, [p.recordId]: e.target.value }))}
                className="shrink-0 rounded-lg border border-hohai-100 bg-white px-1 text-[9px] text-ink-500"
                aria-label="驳回原因"
              >
                {GATE_REJECT_REASONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
              <button
                onClick={() => act(p.recordId, false)}
                className="rounded-lg bg-[#FFF1F2] px-2.5 py-1.5 text-[10px] font-semibold text-danger active:scale-95"
              >
                驳回
              </button>
            </div>
          </Card>
        ))
      )}

      {history.length > 0 && (
        <div className="rounded-xl bg-white/80 px-2.5 py-2">
          <div className="text-[9px] font-semibold text-ink-400">历史记录</div>
          <div className="mt-1 space-y-1">
            {history.map((p) => (
              <div key={p.recordId} className="flex items-center gap-1.5">
                <span className="min-w-0 flex-1 truncate text-[9px] text-ink-500">
                  {p.name} · {p.visitType}
                  {p.code ? ` · ${p.code}` : ''}
                </span>
                <Tag color={STATUS_META[p.status].color} bg={STATUS_META[p.status].bg}>
                  {p.status}
                </Tag>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
