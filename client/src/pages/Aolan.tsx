import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award,
  ChevronDown,
  DoorOpen,
  FileCheck,
  FileText,
  Languages,
  RefreshCw,
  Stamp,
  Wrench,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BackHeader, Card, SectionHeader, Tag } from '../components/ui';
import { GatePassCenter } from '../components/GatePassModule';
import { useApp } from '../store/AppProvider';
import { CAMPUS_NAME, cn } from '../shared/utils';
import { createAolanReq, currentUser, listAolan } from '../services/dataService';

interface ServiceItem {
  key: string;
  icon: LucideIcon;
  tone: string;
  bg: string;
}

const SERVICES: ServiceItem[] = [
  { key: '在读证明', icon: FileText, tone: '#004B97', bg: '#EAF3FB' },
  { key: '成绩单', icon: FileCheck, tone: '#0A6CA8', bg: '#E3EFF9' },
  { key: '学籍异动', icon: RefreshCw, tone: '#5B21B6', bg: '#F5F3FF' },
  { key: '奖助学金', icon: Award, tone: '#B45309', bg: '#FFF7E6' },
  { key: '四六级报名', icon: Languages, tone: '#0E6B4F', bg: '#ECFDF5' },
  { key: '空教室借用', icon: DoorOpen, tone: '#0B84C0', bg: '#EAF3FB' },
  { key: '宿舍报修', icon: Wrench, tone: '#BE123C', bg: '#FFF1F2' },
  { key: '证明盖章', icon: Stamp, tone: '#92600A', bg: '#FFF7E6' },
];

const STATUS_META: Record<string, { color: string; bg: string }> = {
  已完成: { color: '#0E9F6E', bg: '#ECFDF5' },
  办理中: { color: '#B45309', bg: '#FFFBEB' },
  已受理: { color: '#0A6CA8', bg: '#EAF3FB' },
  已驳回: { color: '#BE123C', bg: '#FFF1F2' },
};

const GUIDES = [
  {
    key: '在读证明',
    title: '在读证明 · 办理说明',
    desc: '奥蓝门户在线提交后，教务处 1 个工作日内生成电子版 PDF，可在「我的申请」下载；纸质版请到行政楼 3 楼自助打印机打印并加盖公章。',
  },
  {
    key: '成绩单',
    title: '成绩单 · 办理说明',
    desc: '中英文成绩单支持在线申请，教务处审核后盖章；出国留学用途请备注目标院校，可同步申请信封密封件。',
  },
  {
    key: '学籍异动',
    title: '学籍异动 · 办理说明',
    desc: '休学、复学、转专业等异动需先在奥兰提交申请，附家长签字材料与学院意见，教务处审核周期约 5 个工作日。',
  },
  {
    key: '宿舍报修',
    title: '宿舍报修 · 办理说明',
    desc: '水电、门窗、网络类报修在线提交后自动派单至后勤保障处，紧急漏水请同时拨打宿管值班电话，维修完成后可评价。',
  },
];

export function Aolan() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { rev, bump, toast } = useApp();
  const user = currentUser();
  const requests = useMemo(() => listAolan(), [rev]);
  const [openGuide, setOpenGuide] = useState<string | null>(null);
  const autoGate = searchParams.get('gate') === '1';

  const apply = (type: string) => {
    const res = createAolanReq(type);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  return (
    <div className="pb-6">
      <BackHeader title="奥蓝门户" subtitle="一站式学业事务办理" onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        <div className="hohai-gradient overflow-hidden rounded-2xl px-3.5 py-3 text-white shadow-soft">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-[16px] font-black">
              {user.name.slice(0, 1)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[14px] font-bold">{user.name}</span>
                <span className="rounded-full bg-white/20 px-1.5 py-[2px] text-[8.5px] font-medium">本科生</span>
              </div>
              <div className="mt-0.5 truncate text-[9.5px] text-white/80">学号 {user.studentNo}</div>
              <div className="mt-0.5 truncate text-[9.5px] text-white/80">
                {user.college} · {CAMPUS_NAME[user.homeCampusId]}
              </div>
            </div>
            <div className="shrink-0 text-right text-[8.5px] leading-relaxed text-white/75">
              奥蓝门户
              <br />
              已实名认证
            </div>
          </div>
        </div>

        <SectionHeader
          className="mt-3"
          title="常用服务"
          subtitle="点击即可在线提交，进度实时同步"
          icon={<FileText size={13} className="text-hohai-600" />}
        />
        <div className="rounded-2xl border border-white/80 bg-white px-1.5 py-3 shadow-soft">
          <div className="grid grid-cols-4 gap-y-3.5">
            {SERVICES.map((s) => {
              const Icon = s.icon;
              return (
                <button key={s.key} onClick={() => apply(s.key)} className="flex flex-col items-center gap-1 active:scale-95">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-[13px]"
                    style={{ background: s.bg, color: s.tone }}
                  >
                    <Icon size={18} />
                  </span>
                  <span className="text-[9.5px] font-semibold leading-none text-ink-700">{s.key}</span>
                </button>
              );
            })}
          </div>
        </div>

        <SectionHeader
          className="mt-3"
          title="入校报备"
          subtitle="亲友 / 车辆临时入校 · 保卫处审批"
          icon={<DoorOpen size={13} className="text-[#0A6CA8]" />}
        />
        <GatePassCenter autoOpen={autoGate} />

        <SectionHeader
          className="mt-3"
          title="我的申请"
          subtitle={`共 ${requests.length} 条 · 状态实时更新`}
          icon={<FileCheck size={13} className="text-hohai-600" />}
        />
        <div className="space-y-2">
          {requests.map((r) => {
            const meta = STATUS_META[r.status] ?? { color: '#51677D', bg: '#F1F5F9' };
            return (
              <Card key={r.id} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink-800">{r.title}</span>
                  <Tag color={meta.color} bg={meta.bg}>
                    {r.status}
                  </Tag>
                </div>
                <div className="mt-1 text-[9px] text-ink-400">
                  {r.time} · {r.type}
                </div>
                <div className="mt-1.5 rounded-lg bg-hohai-50/60 px-2 py-1.5 text-[9.5px] leading-relaxed text-ink-500">
                  {r.note}
                </div>
              </Card>
            );
          })}
        </div>

        <SectionHeader
          className="mt-3"
          title="办事指南"
          subtitle="点击展开办理说明"
          icon={<Award size={13} className="text-[#B45309]" />}
        />
        <div className="space-y-1.5">
          {GUIDES.map((g) => {
            const open = openGuide === g.key;
            return (
              <Card key={g.key} className="overflow-hidden">
                <button
                  onClick={() => setOpenGuide((prev) => (prev === g.key ? null : g.key))}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left active:bg-hohai-50/60"
                >
                  <span className="text-[11.5px] font-semibold text-ink-800">{g.title}</span>
                  <ChevronDown size={14} className={cn('shrink-0 text-ink-300 transition-transform', open && 'rotate-180')} />
                </button>
                {open && (
                  <p className="border-t border-hohai-50 px-3 py-2 text-[10px] leading-relaxed text-ink-500">{g.desc}</p>
                )}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
