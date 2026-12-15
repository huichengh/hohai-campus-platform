import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Award,
  CalendarCheck,
  ChevronDown,
  DoorOpen,
  ExternalLink,
  FileCheck,
  FileText,
  FlaskConical,
  Languages,
  Megaphone,
  Stamp,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BackHeader, Card, SectionHeader, Sheet, Tag, inputClass } from '../components/ui';
import { GatePassCenter } from '../components/GatePassModule';
import { AttachmentUploader } from '../components/AttachmentUploader';
import { AolanApprovalList } from '../components/AolanApproval';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS, ROLE_META } from '../shared/constants';
import { CAMPUS_NAME, cn, localToday } from '../shared/utils';
import { escapeHtml, printHtmlDocument } from '../shared/printDoc';
import {
  currentUser,
  getExtracurricular,
  gpaOf,
  isGuest,
  listAolan,
  listCampusNotices,
  listGrades,
  requestEmptyRoom,
  submitAolanForm,
} from '../services/dataService';
import type { AttachmentItem, CampusId } from '../shared/types';

interface ServiceItem {
  key: string;
  icon: LucideIcon;
  tone: string;
  bg: string;
}

const SERVICES: ServiceItem[] = [
  { key: '在读证明', icon: FileText, tone: '#004B97', bg: '#EAF3FB' },
  { key: '成绩单', icon: FileCheck, tone: '#0A6CA8', bg: '#E3EFF9' },
  { key: '科研汇总', icon: FlaskConical, tone: '#5B21B6', bg: '#F5F3FF' },
  { key: '奖助学金', icon: Award, tone: '#B45309', bg: '#FFF7E6' },
  { key: '四六级报名', icon: Languages, tone: '#0E6B4F', bg: '#ECFDF5' },
  { key: '空教室借用', icon: DoorOpen, tone: '#0B84C0', bg: '#EAF3FB' },
  { key: '请假审批', icon: CalendarCheck, tone: '#BE123C', bg: '#FFF1F2' },
  { key: '盖章与报销', icon: Stamp, tone: '#92600A', bg: '#FFF7E6' },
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
    desc: '奥蓝门户可直接预览电子版并导出 PDF（含教务电子章）；纸质版请到行政楼 3 楼自助打印机打印并加盖公章。',
  },
  {
    key: '成绩单',
    title: '成绩单 · 办理说明',
    desc: '学业成绩单电子版支持在线预览并一键导出 PDF（电子签章），无需提交等待审批；出国留学用途可另行申请信封密封件。',
  },
  {
    key: '科研汇总',
    title: '科研汇总 · 办理说明',
    desc: '聚合河海大学科研院、大创项目管理平台、学科竞赛汇总与知网文献库，申报通知与结题材料统一从对应平台提交。',
  },
  {
    key: '奖助学金',
    title: '奖助学金 · 办理说明',
    desc: '国家奖学金、严恺奖学金、励志奖学金与助学金统一在线申请，系统自动带入 GPA 与素拓数据，提交后推送学院学工办评审。',
  },
  {
    key: '盖章与报销',
    title: '盖章与报销 · 办理说明',
    desc: '证明材料盖章与科研社团经费报销可在线选择接收人（学院教务秘书 / 财务报销审核员），附件齐全后按提示送交纸质材料。',
  },
  {
    key: '请假审批',
    title: '请假审批 · 办理说明',
    desc: '病假 / 事假需先在奥蓝提交申请并注明起止时间与去向，提交后自动推送本班班主任审批；离校超过 3 天须附家长知情同意材料。',
  },
];

const RESEARCH_LINKS = [
  { name: '河海大学科研院', desc: '科研项目申报与成果登记', url: 'https://kyy.hhu.edu.cn' },
  { name: '大学生创新创业训练计划', desc: '大创项目申报 / 中期 / 结题', url: 'https://cxcy.hhu.edu.cn' },
  { name: '学科竞赛汇总', desc: '教务处竞赛通知与报名入口', url: 'https://jwc.hhu.edu.cn' },
  { name: '中国知网', desc: '文献检索、下载与引文导出', url: 'https://www.cnki.net' },
];

const ROOM_OPTIONS: Record<CampusId, string[]> = {
  jiangning: ['博学楼 201', '励学楼 210', '致用楼 402'],
  xikanglu: ['闻天馆 302', '工程馆 205', '北教 401'],
  changzhou: ['中央书院 201', '公共教学楼 A 栋 305', '公共教学楼 B 栋 402'],
};

const TARGET_OPTIONS = ['班主任（张教授）', '辅导员（李老师）', '学院教务秘书', '财务报销审核员'];
const AWARD_OPTIONS = ['国家奖学金', '严恺奖学金', '励志奖学金', '助学金'];
const SEAL_OPTIONS = ['证明材料盖章', '科研社团经费报销', '实习政审盖章'];

export function Aolan() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { rev, bump, toast, role } = useApp();
  const user = currentUser();
  const requests = useMemo(() => listAolan(), [rev]);
  const notices = useMemo(() => listCampusNotices(user.homeCampusId), [rev, user.homeCampusId]);
  const grades = useMemo(() => listGrades(), [rev]);
  const gpa = useMemo(() => gpaOf(grades), [grades]);
  const extra = useMemo(() => getExtracurricular(), [rev]);

  const [openGuide, setOpenGuide] = useState<string | null>(null);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const autoGate = searchParams.get('gate') === '1';

  const [transcriptOpen, setTranscriptOpen] = useState(searchParams.get('service') === 'transcript');
  const [proofOpen, setProofOpen] = useState(false);
  const [researchOpen, setResearchOpen] = useState(false);
  const [cetOpen, setCetOpen] = useState(false);

  const [applyKey, setApplyKey] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [applyForm, setApplyForm] = useState({
    campus: user.homeCampusId as CampusId,
    room: ROOM_OPTIONS[user.homeCampusId][0],
    date: localToday(),
    period: '18:30-21:30',
    people: '4',
    reason: '',
    contact: '',
    leaveKind: '病假',
    start: localToday(),
    end: localToday(),
    offCampus: true,
    emergency: '',
    sealItem: SEAL_OPTIONS[0],
    copies: '1',
    amount: '',
    target: TARGET_OPTIONS[0],
    awardKind: AWARD_OPTIONS[0],
    statement: '',
  });

  const patch = (values: Partial<typeof applyForm>) => setApplyForm((f) => ({ ...f, ...values }));

  /* 切换账号 / 角色：关闭表单并清空旧输入与附件 */
  useEffect(() => {
    setApplyKey(null);
    setAttachments([]);
    setApplyForm((f) => ({
      ...f,
      campus: user.homeCampusId,
      room: ROOM_OPTIONS[user.homeCampusId][0],
      date: localToday(),
      start: localToday(),
      end: localToday(),
    }));
  }, [role, user.id, user.homeCampusId]);

  const openApply = (key: string) => {
    if (isGuest()) {
      toast('请先到「我的」完成登录认证', 'error');
      navigate('/profile');
      return;
    }
    const studentOnly = ['在读证明', '成绩单', '奖助学金', '四六级报名', '请假审批'];
    if (studentOnly.includes(key) && role !== 'student') {
      toast(role === 'teacher' ? '请前往教师工作台审批，学生业务由学生本人办理' : '请前往后勤工作台审批，学生业务由学生本人办理', 'error');
      return;
    }
    setAttachments([]);
    setApplyForm((f) => ({
      ...f,
      campus: user.homeCampusId,
      room: ROOM_OPTIONS[user.homeCampusId][0],
      date: localToday(),
      start: localToday(),
      end: localToday(),
      reason: '',
      contact: '',
      emergency: '',
      statement: '',
    }));
    if (key === '在读证明') {
      setProofOpen(true);
      return;
    }
    if (key === '成绩单') {
      setTranscriptOpen(true);
      return;
    }
    if (key === '科研汇总') {
      setResearchOpen(true);
      return;
    }
    if (key === '四六级报名') {
      setCetOpen(true);
      return;
    }
    setApplyKey(key);
  };

  const submitApply = () => {
    if (!applyKey) return;
    if (applyKey === '空教室借用') {
      const people = Number(applyForm.people);
      if (!applyForm.date || applyForm.date < localToday()) {
        toast('借用日期不能早于今天', 'error');
        return;
      }
      if (!applyForm.reason.trim() || !applyForm.contact.trim() || !Number.isFinite(people) || people < 1) {
        toast('请补全借用事由、人数与联系方式', 'error');
        return;
      }
      const res = requestEmptyRoom({
        campusId: applyForm.campus,
        room: applyForm.room,
        time: applyForm.period,
        date: applyForm.date,
        people,
        reason: applyForm.reason.trim(),
        contact: applyForm.contact.trim(),
        attachments,
      });
      toast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        setApplyKey(null);
        bump();
      }
      return;
    }
    if (applyKey === '请假审批') {
      if (applyForm.start < localToday() || applyForm.end < applyForm.start) {
        toast('请假开始日期不能早于今天，结束日期不能早于开始日期', 'error');
        return;
      }
      if (!applyForm.reason.trim() || !applyForm.emergency.trim()) {
        toast('请填写请假原因与紧急联系人', 'error');
        return;
      }
      const res = submitAolanForm({
        type: '请假审批',
        title: `请假申请 · ${applyForm.leaveKind} ${applyForm.start}~${applyForm.end}`,
        note: `${applyForm.start} 至 ${applyForm.end} · ${applyForm.offCampus ? '离校' : '不离校'} · 原因：${applyForm.reason.trim()} · 紧急联系人：${applyForm.emergency.trim()} · 已推送至：班主任 张教授`,
        attachments,
      });
      toast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        setApplyKey(null);
        bump();
      }
      return;
    }
    if (applyKey === '盖章与报销') {
      if (!applyForm.reason.trim()) {
        toast('请填写事项说明', 'error');
        return;
      }
      const amount = applyForm.sealItem === '科研社团经费报销' ? `报销金额 ¥${applyForm.amount || '0'}` : `份数 ${applyForm.copies || '1'} 份`;
      const res = submitAolanForm({
        type: '盖章与报销',
        title: `${applyForm.sealItem}申请`,
        note: `事项：${applyForm.sealItem} · ${amount} · 说明：${applyForm.reason.trim()} · 已推送至：${applyForm.target}`,
        attachments,
        targetUserId: applyForm.target.includes('财务') ? 'user_staff_1' : 'user_teacher_1',
        targetName: applyForm.target,
      });
      toast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        setApplyKey(null);
        bump();
      }
      return;
    }
    if (applyKey === '奖助学金') {
      if (!applyForm.statement.trim()) {
        toast('请填写申请陈述', 'error');
        return;
      }
      const res = submitAolanForm({
        type: '奖助学金',
        title: `${applyForm.awardKind}申请`,
        note: `类别：${applyForm.awardKind} · GPA ${gpa.gpa.toFixed(2)} · 素拓 ${extra.credits.toFixed(1)} 分 · 陈述：${applyForm.statement.trim()} · 已推送至：学院学工办评审`,
        attachments,
      });
      toast(res.message, res.ok ? 'success' : 'error');
      if (res.ok) {
        setApplyKey(null);
        bump();
      }
    }
  };

  /* ------------------------------ 成绩单 / 在读证明 PDF ------------------------------ */

  const terms = useMemo(() => Array.from(new Set(grades.map((g) => g.term))), [grades]);

  const transcriptHtml = () => {
    const rows = terms
      .map((term) => {
        const list = grades.filter((g) => g.term === term);
        return `<tr><td class="left" colspan="4"><b>${term}</b></td></tr>${list
          .map(
            (g) =>
              `<tr><td class="left">${g.course}</td><td>${g.type}</td><td>${g.credit}</td><td>${g.score}</td></tr>`,
          )
          .join('')}`;
      })
      .join('');
    return `
      <h1>河海大学学业成绩单</h1>
      <div class="sub">HOHAI UNIVERSITY · ACADEMIC TRANSCRIPT（电子版）</div>
      <div class="demo">【项目演示样表 · 模拟数据】仅供「水之子 Howave」功能展示，非学校教务系统正式出具证明。</div>
      <div class="meta">
        <div>姓名：${escapeHtml(user.name)}</div><div>学号：${escapeHtml(user.studentNo)}</div>
        <div>学院：${escapeHtml(user.college)}</div><div>校区：${escapeHtml(CAMPUS_NAME[user.homeCampusId])}</div>
      </div>
      <table>
        <thead><tr><th style="width:44%">课程</th><th>类别</th><th>学分</th><th>成绩</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="summary">
        4.0 制 GPA：${gpa.gpa.toFixed(2)} · 百分制加权成绩：${gpa.weighted.toFixed(2)} · 已修学分：${gpa.credits}
      </div>
      <div class="seal"><div class="seal-circle"><b>演示样表</b><span>非正式证明</span><span>仅功能展示</span></div></div>
      <div class="note">本页为项目演示样表，数据为模拟数据，不代表学校教务系统正式成绩；正式成绩单请以学校教务系统为准。</div>`;
  };

  const proofHtml = () => `
      <h1>河海大学在读证明</h1>
      <div class="sub">CERTIFICATE OF ENROLLMENT（电子版）</div>
      <div class="demo">【项目演示样表 · 模拟数据】仅供「水之子 Howave」功能展示，非学校教务系统正式出具证明。</div>
      <div class="meta">
        <div>姓名：${escapeHtml(user.name)}</div><div>学号：${escapeHtml(user.studentNo)}</div>
        <div>学院：${escapeHtml(user.college)}</div><div>校区：${escapeHtml(CAMPUS_NAME[user.homeCampusId])}</div>
      </div>
      <p style="margin-top:22px;font-size:12.5px;line-height:2;">
        兹证明 ${escapeHtml(user.name)}（学号 ${escapeHtml(user.studentNo)}）系我校 ${escapeHtml(user.college)} 全日制在读学生，
        当前为 ${user.studentNo.slice(0, 4)} 级本科生，学制四年。特此证明。
      </p>
      <div class="seal"><div class="seal-circle"><b>演示样表</b><span>非正式证明</span><span>仅功能展示</span></div></div>
      <div class="note">本页为项目演示样表，数据为模拟数据，不代表学校教务系统正式出具证明。</div>`;

  const exportTranscript = () => {
    if (!printHtmlDocument('河海大学学业成绩单', transcriptHtml())) {
      toast('浏览器拦截了新窗口，请允许弹窗后重试', 'error');
      return;
    }
    toast('已打开打印视图，可直接另存为 PDF', 'success');
  };

  const exportProof = () => {
    if (!printHtmlDocument('河海大学在读证明', proofHtml())) {
      toast('浏览器拦截了新窗口，请允许弹窗后重试', 'error');
      return;
    }
    toast('已打开打印视图，可直接另存为 PDF', 'success');
  };

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener');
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
                <span className="rounded-full bg-white/20 px-1.5 py-[2px] text-[8.5px] font-medium">{ROLE_META[role].label}</span>
              </div>
              <div className="mt-0.5 truncate text-[9.5px] text-white/80">
                {role === 'guest'
                  ? '游客预览 · 未认证'
                  : `${role === 'staff' || role === 'teacher' ? '工号' : '学号'} ${user.studentNo}`}
              </div>
              <div className="mt-0.5 truncate text-[9.5px] text-white/80">
                {user.college} · {CAMPUS_NAME[user.homeCampusId]}
              </div>
            </div>
            <div className="shrink-0 text-right text-[8.5px] leading-relaxed text-white/75">
              奥蓝门户
              <br />
              {role === 'guest' ? '游客预览 · 未认证' : '已实名认证'}
            </div>
          </div>
        </div>

        <div className="mt-2">
          <button
            onClick={() => setNoticeOpen((v) => !v)}
            className="flex w-full items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-soft active:scale-[0.99]"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FFF7E6] text-[#B45309]">
              <Megaphone size={13} />
            </span>
            <span className="min-w-0 flex-1 text-left">
              <span className="block text-[8.5px] font-semibold text-ink-400">校级 / 院级官方公告</span>
              <span className="mt-0.5 block truncate text-[10.5px] font-semibold text-ink-800">{notices[0]?.title}</span>
            </span>
            <ChevronDown size={13} className={cn('shrink-0 text-ink-300 transition', noticeOpen && 'rotate-180')} />
          </button>
          {noticeOpen && (
            <div className="mt-1.5 space-y-1.5">
              {notices.map((n) => (
                <div key={n.id} className="rounded-xl bg-white px-3 py-2 shadow-sm">
                  <div className="flex items-center gap-1.5">
                    <Tag color="#92600A" bg="#FFF7E6">{n.dept}</Tag>
                    <span className="ml-auto text-[8px] text-ink-300">{CAMPUS_NAME[n.campusId]}</span>
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-600">{n.title}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <SectionHeader
          className="mt-3"
          title="常用服务"
          subtitle="表单直连审批人，进度实时同步"
          icon={<FileText size={13} className="text-hohai-600" />}
        />
        <div className="rounded-2xl border border-white/80 bg-white px-1.5 py-3 shadow-soft">
          <div className="grid grid-cols-4 gap-y-3.5">
            {SERVICES.map((s) => {
              const Icon = s.icon;
              return (
                <button key={s.key} onClick={() => openApply(s.key)} className="flex flex-col items-center gap-1 active:scale-95">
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

        {(role === 'teacher' || role === 'staff') && (
          <>
            <SectionHeader
              className="mt-3"
              title="待我审批的奥蓝事务"
              subtitle="学生提交后实时推送 · 含全部附件材料"
              icon={<FileCheck size={13} className="text-[#0E6B4F]" />}
            />
            <AolanApprovalList campusId={user.homeCampusId} />
          </>
        )}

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

      {/* 成绩单预览：直出 PDF，无需提交等待审批 */}
      <Sheet
        open={transcriptOpen}
        onClose={() => setTranscriptOpen(false)}
        title="河海大学学业成绩单（电子版）"
        footer={
          <button
            onClick={exportTranscript}
            className="w-full rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.99]"
          >
            直接导出 PDF
          </button>
        }
      >
        <div className="rounded-xl border border-hohai-100 bg-white px-3 py-3">
          <div className="text-center text-[15px] font-black tracking-[3px] text-ink-900">河海大学学业成绩单</div>
          <div className="mt-1 text-center text-[8.5px] text-ink-400">HOHAI UNIVERSITY · ACADEMIC TRANSCRIPT（电子版）</div>
          <div className="mt-1 rounded-md border border-dashed border-[#C0392B] px-2 py-1 text-center text-[8px] leading-relaxed text-[#C0392B]">
            【项目演示样表 · 模拟数据】仅供功能展示，非学校教务系统正式出具证明
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[9.5px] text-ink-600">
            <span>姓名：{user.name}</span>
            <span>学号：{user.studentNo}</span>
            <span className="col-span-2">学院：{user.college}</span>
            <span className="col-span-2">校区：{CAMPUS_NAME[user.homeCampusId]}</span>
          </div>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-hohai-50 px-2 py-1.5 text-[9.5px]">
            <span className="font-bold text-hohai-700">GPA（4.0）{gpa.gpa.toFixed(2)}</span>
            <span className="text-ink-400">加权 {gpa.weighted.toFixed(2)}</span>
            <span className="text-ink-400">学分 {gpa.credits}</span>
          </div>
          <div className="mt-2 max-h-[220px] overflow-y-auto rounded-lg border border-hohai-50">
            {terms.map((term) => (
              <div key={term}>
                <div className="bg-hohai-50/80 px-2 py-1 text-[9px] font-bold text-hohai-700">{term}</div>
                {grades
                  .filter((g) => g.term === term)
                  .map((g) => (
                    <div key={g.id} className="flex items-center gap-2 border-t border-hohai-50 px-2 py-1 text-[9px]">
                      <span className="min-w-0 flex-1 truncate text-ink-600">{g.course}</span>
                      <span className="shrink-0 text-ink-300">{g.credit} 学分</span>
                      <span className="tnum shrink-0 font-bold text-ink-800">{g.score}</span>
                    </div>
                  ))}
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-end">
            <div className="flex h-16 w-16 -rotate-12 flex-col items-center justify-center rounded-full border-2 border-[#C0392B] text-[7px] leading-tight text-[#C0392B]">
              <b className="text-[8px]">河海大学</b>
              <span>教务处</span>
              <span>成绩证明章</span>
            </div>
          </div>
        </div>
        <p className="mt-2 text-[8.5px] leading-relaxed text-ink-400">
          电子签章与纸质盖章具有同等效力，导出后可直接保存为 PDF，无需提交等待审批。
        </p>
      </Sheet>

      {/* 在读证明预览 */}
      <Sheet
        open={proofOpen}
        onClose={() => setProofOpen(false)}
        title="河海大学在读证明（电子版）"
        footer={
          <button
            onClick={exportProof}
            className="w-full rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.99]"
          >
            直接导出 PDF
          </button>
        }
      >
        <div className="rounded-xl border border-hohai-100 bg-white px-3 py-3">
          <div className="text-center text-[15px] font-black tracking-[3px] text-ink-900">河海大学在读证明</div>
          <div className="mt-1 text-center text-[8.5px] text-ink-400">CERTIFICATE OF ENROLLMENT（电子版）</div>
          <div className="mt-1 rounded-md border border-dashed border-[#C0392B] px-2 py-1 text-center text-[8px] leading-relaxed text-[#C0392B]">
            【项目演示样表 · 模拟数据】仅供功能展示，非学校教务系统正式出具证明
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-ink-600">
            兹证明 {user.name}（学号 {user.studentNo}）系我校 {user.college} 全日制在读学生，当前为{' '}
            {user.studentNo.slice(0, 4)} 级本科生，学制四年。特此证明。
          </p>
          <div className="mt-2 flex justify-end">
            <div className="flex h-16 w-16 -rotate-12 flex-col items-center justify-center rounded-full border-2 border-[#C0392B] text-[7px] leading-tight text-[#C0392B]">
              <b className="text-[8px]">河海大学</b>
              <span>教务处</span>
              <span>学籍证明章</span>
            </div>
          </div>
        </div>
      </Sheet>

      {/* 科研汇总 */}
      <Sheet open={researchOpen} onClose={() => setResearchOpen(false)} title="科研与学科竞赛汇总">
        <div className="space-y-1.5">
          {RESEARCH_LINKS.map((r) => (
            <button
              key={r.name}
              onClick={() => openExternal(r.url)}
              className="flex w-full items-center gap-2 rounded-xl bg-hohai-50/70 px-2.5 py-2 text-left active:scale-[0.99]"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#5B21B6]">
                <FlaskConical size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10.5px] font-semibold text-ink-800">{r.name}</span>
                <span className="mt-0.5 block truncate text-[8.5px] text-ink-400">{r.desc}</span>
              </span>
              <ExternalLink size={12} className="shrink-0 text-ink-300" />
            </button>
          ))}
          <p className="px-1 text-[8.5px] leading-relaxed text-ink-300">
            科研项目、大创与竞赛材料均从对应官方平台提交，校内汇总仅作导航。
          </p>
        </div>
      </Sheet>

      {/* 四六级报名 */}
      <Sheet open={cetOpen} onClose={() => setCetOpen(false)} title="全国大学英语四、六级考试报名">
        <div className="rounded-xl bg-[#ECFDF5] px-3 py-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0E6B4F]">
            <Languages size={13} />
            官方报名入口 · CET
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-ink-600">
            全国大学英语四、六级考试报名统一在教育部教育考试院官网进行，请使用学号完成注册与缴费。
          </p>
          <div className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[10px] font-semibold text-[#0E6B4F]">
            https://cet-bm.neea.edu.cn
          </div>
          <button
            onClick={() => openExternal('https://cet-bm.neea.edu.cn')}
            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-[#0E6B4F] py-2 text-[11px] font-semibold text-white active:scale-[0.99]"
          >
            <ExternalLink size={12} />
            打开官方报名网址
          </button>
        </div>
      </Sheet>

      {/* 通用办理表单：空教室借用 / 请假 / 盖章报销 / 奖助学金 */}
      <Sheet
        open={Boolean(applyKey)}
        onClose={() => setApplyKey(null)}
        title={applyKey ? `${applyKey} · 在线办理` : ''}
        footer={
          <button
            onClick={submitApply}
            className="w-full rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.99]"
          >
            提交申请
          </button>
        }
      >
        {applyKey === '空教室借用' && (
          <div className="space-y-2">
            <div className="rounded-xl bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-hohai-700">
              提交后推送至：学校教室借用负责人 · 教务处教室管理科 / 物业教室管理员
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[9px] font-semibold text-ink-400">
                校区
                <select
                  value={applyForm.campus}
                  onChange={(e) =>
                    patch({ campus: e.target.value as CampusId, room: ROOM_OPTIONS[e.target.value as CampusId][0] })
                  }
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                >
                  {CAMPUS_TABS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.short}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                教室
                <select
                  value={applyForm.room}
                  onChange={(e) => patch({ room: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                >
                  {ROOM_OPTIONS[applyForm.campus].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                借用日期
                <input
                  type="date"
                  value={applyForm.date}
                  onChange={(e) => patch({ date: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                时段
                <input
                  value={applyForm.period}
                  onChange={(e) => patch({ period: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                人数
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={applyForm.people}
                  onChange={(e) => patch({ people: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                联系方式
                <input
                  value={applyForm.contact}
                  onChange={(e) => patch({ contact: e.target.value })}
                  placeholder="手机号 / 微信"
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
            </div>
            <label className="block text-[9px] font-semibold text-ink-400">
              用途事由
              <input
                value={applyForm.reason}
                onChange={(e) => patch({ reason: e.target.value })}
                placeholder="例如：小组课程设计讨论"
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
              />
            </label>
          </div>
        )}

        {applyKey === '请假审批' && (
          <div className="space-y-2">
            <div className="rounded-xl bg-hohai-50 px-2.5 py-2 text-[9px] leading-relaxed text-hohai-700">
              提交后自动定向推送至：班主任 张教授（教师端可查收审批）
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[9px] font-semibold text-ink-400">
                请假类型
                <select
                  value={applyForm.leaveKind}
                  onChange={(e) => patch({ leaveKind: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                >
                  {['病假', '事假', '公假'].map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                是否离校
                <select
                  value={applyForm.offCampus ? 'yes' : 'no'}
                  onChange={(e) => patch({ offCampus: e.target.value === 'yes' })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                >
                  <option value="yes">离校</option>
                  <option value="no">不离校</option>
                </select>
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                开始日期
                <input
                  type="date"
                  value={applyForm.start}
                  onChange={(e) => patch({ start: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
              <label className="block text-[9px] font-semibold text-ink-400">
                结束日期
                <input
                  type="date"
                  value={applyForm.end}
                  onChange={(e) => patch({ end: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                />
              </label>
            </div>
            <label className="block text-[9px] font-semibold text-ink-400">
              紧急联系人
              <input
                value={applyForm.emergency}
                onChange={(e) => patch({ emergency: e.target.value })}
                placeholder="姓名 + 手机号"
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
              />
            </label>
            <label className="block text-[9px] font-semibold text-ink-400">
              请假原因
              <textarea
                value={applyForm.reason}
                onChange={(e) => patch({ reason: e.target.value })}
                rows={2}
                className={cn(inputClass, 'mt-1 px-2 py-1.5 text-[10px]')}
              />
            </label>
          </div>
        )}

        {applyKey === '盖章与报销' && (
          <div className="space-y-2">
            <label className="block text-[9px] font-semibold text-ink-400">
              办理事项
              <select
                value={applyForm.sealItem}
                onChange={(e) => patch({ sealItem: e.target.value })}
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
              >
                {SEAL_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {applyForm.sealItem === '科研社团经费报销' ? (
                <label className="block text-[9px] font-semibold text-ink-400">
                  报销金额（元）
                  <input
                    type="number"
                    min={0}
                    value={applyForm.amount}
                    onChange={(e) => patch({ amount: e.target.value })}
                    className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                  />
                </label>
              ) : (
                <label className="block text-[9px] font-semibold text-ink-400">
                  份数
                  <input
                    type="number"
                    min={1}
                    value={applyForm.copies}
                    onChange={(e) => patch({ copies: e.target.value })}
                    className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                  />
                </label>
              )}
              <label className="block text-[9px] font-semibold text-ink-400">
                选择推送对象
                <select
                  value={applyForm.target}
                  onChange={(e) => patch({ target: e.target.value })}
                  className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
                >
                  {TARGET_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block text-[9px] font-semibold text-ink-400">
              事项说明
              <textarea
                value={applyForm.reason}
                onChange={(e) => patch({ reason: e.target.value })}
                rows={2}
                className={cn(inputClass, 'mt-1 px-2 py-1.5 text-[10px]')}
              />
            </label>
          </div>
        )}

        {applyKey === '奖助学金' && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 rounded-xl bg-[#FFF7E6] px-2.5 py-2 text-[9.5px] text-[#92600A]">
              <span className="font-bold">GPA {gpa.gpa.toFixed(2)}</span>
              <span>素拓 {extra.credits.toFixed(1)} 分</span>
              <span className="ml-auto">自动带入当前成绩</span>
            </div>
            <label className="block text-[9px] font-semibold text-ink-400">
              奖助类别
              <select
                value={applyForm.awardKind}
                onChange={(e) => patch({ awardKind: e.target.value })}
                className={cn(inputClass, 'mt-1 h-9 px-2 text-[10px]')}
              >
                {AWARD_OPTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-[9px] font-semibold text-ink-400">
              申请陈述
              <textarea
                value={applyForm.statement}
                onChange={(e) => patch({ statement: e.target.value })}
                rows={3}
                placeholder="简述学业表现、科研竞赛与志愿服务经历"
                className={cn(inputClass, 'mt-1 px-2 py-1.5 text-[10px]')}
              />
            </label>
            <p className="px-1 text-[8.5px] text-ink-300">提交后推送至：学院学工办评审</p>
          </div>
        )}

        {applyKey && <AttachmentUploader value={attachments} onChange={setAttachments} max={12} sample />}
      </Sheet>
    </div>
  );
}
