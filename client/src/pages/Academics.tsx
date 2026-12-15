import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  BadgeCheck,
  Bot,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Clock,
  Download,
  FileText,
  GraduationCap,
  History,
  Lock,
  MapPin,
  MessageSquare,
  Send,
  Sparkles,
  Upload,
  Users,
  Wallet,
  X,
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
import { TimetableView } from '../components/TimetableView';
import { CourseSearchBar } from '../components/CourseSearch';
import { AolanApprovalList } from '../components/AolanApproval';
import { MockInterview } from '../components/MockInterview';
import { useApp } from '../store/AppProvider';
import { CAMPUS_TABS, CAREER_INDUSTRIES, SLOT_TIMES, WEEKDAYS } from '../shared/constants';
import { daysToExam } from '../shared/calendar';
import { registerResourceBlob } from '../shared/fileDownload';
import { cn, formatRelative } from '../shared/utils';
import { chat, matchCourse, polishText } from '../services/aiClient';
import {
  JOB_STAGES,
  RESOURCE_DOWNLOAD_COST,
  addCourseGuide,
  addPrivateAdvice,
  addRecord,
  adoptAdvice,
  advanceApplication,
  applyJob,
  claimCourse,
  currentUser,
  downloadResource,
  hasKaoyanCheckinToday,
  isCareerJoined,
  isGuest,
  joinAuditGroup,
  joinCareerTalk,
  kaoyanCheckIn,
  listAlumniReferrals,
  listApplications,
  listAuditGroups,
  listCampusNotices,
  listCareer,
  listCourses,
  listMockInterviews,
  listPendingRoomRequests,
  listResources,
  listTimetable,
  publishCampusNotice,
  reviewRoomRequest,
  teacherStats,
} from '../services/dataService';
import type {
  CareerIndustry,
  CareerItem,
  Course,
  ResourceItem,
  SessionRole,
  TimetableSlot,
} from '../shared/types';

type AcademicsTab = 'courses' | 'career' | 'resources' | 'timetable';

const TAB_KEYS: AcademicsTab[] = ['courses', 'career', 'resources', 'timetable'];

const RESOURCE_TYPES = ['PDF', 'DOCX', 'ZIP', 'PPT'];

const RESOURCE_TYPE_META: Record<string, { color: string; bg: string }> = {
  PDF: { color: '#BE123C', bg: '#FFF1F2' },
  DOCX: { color: '#0A6CA8', bg: '#EAF3FB' },
  ZIP: { color: '#92600A', bg: '#FFF7E6' },
  PPT: { color: '#B45309', bg: '#FFF7ED' },
};

const PICK_EXAMPLES = [
  '我想选一门偏实践、每周投入不超过 6 小时的水利专业课',
  '我准备考研，想先补数学基础，哪门课更适配？',
];

const COMPLAINT_SAMPLE =
  '老师讲得太快了，作业又多，课件也不提前发，期末根本复习不完，真的有点受不了。';

export function Academics() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { rev, bump, role, toast, setAiOpen, points, campusId, user } = useApp();

  const rawTab = params.get('tab') as AcademicsTab | null;
  const tab: AcademicsTab = rawTab && TAB_KEYS.includes(rawTab) ? rawTab : 'courses';

  const setTab = (next: AcademicsTab) => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p, { replace: true });
  };

  const courses = useMemo(() => listCourses(), [rev]);
  const careers = useMemo(() => listCareer(), [rev]);
  const resources = useMemo(() => listResources(), [rev]);
  const slots = useMemo(() => listTimetable(), [rev]);
  const applications = useMemo(() => listApplications(), [rev]);
  const referrals = useMemo(() => listAlumniReferrals(), [rev]);
  const auditGroups = useMemo(() => listAuditGroups(), [rev]);
  const mockHistory = useMemo(() => listMockInterviews(), [rev]);
  const teacher = useMemo(() => teacherStats(), [rev]);
  const checkedIn = useMemo(() => hasKaoyanCheckinToday(), [rev]);

  /* ------------------------------ 课程百科 ------------------------------ */
  const [guideTarget, setGuideTarget] = useState<Course | null>(null);
  const [guideText, setGuideText] = useState('');
  const [guideTip, setGuideTip] = useState('');
  const [guideLoading, setGuideLoading] = useState(false);
  const guideSeqRef = useRef(0);
  const writeSeqRef = useRef(0);
  const pickSeqRef = useRef(0);

  const [writeTarget, setWriteTarget] = useState<Course | null>(null);
  const [writeDraft, setWriteDraft] = useState('');
  const [writeTip, setWriteTip] = useState('');
  const [writeLoading, setWriteLoading] = useState(false);

  const [adviceTarget, setAdviceTarget] = useState<Course | null>(null);
  const [adviceText, setAdviceText] = useState('');

  const [workbenchOpen, setWorkbenchOpen] = useState(true);
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeDept, setNoticeDept] = useState('水利水电学院');
  const [expandId, setExpandId] = useState<string | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickPrompt, setPickPrompt] = useState('');
  const [pickText, setPickText] = useState('');
  const [pickCourses, setPickCourses] = useState<Course[]>([]);
  const [pickLoading, setPickLoading] = useState(false);
  const [highlightIds, setHighlightIds] = useState<string[]>([]);

  /* 独立课表页「AI 选课」联动：带 pick=1 进入时直接打开选课抽屉 */
  useEffect(() => {
    if (params.get('pick') !== '1') return;
    setPickerOpen(true);
    const next = new URLSearchParams(params);
    next.delete('pick');
    setParams(next, { replace: true });
  }, [params, setParams]);

  /* ------------------------------ 考研校招 ------------------------------ */
  const [careerCampus, setCareerCampus] = useState<'all' | string>('all');
  const [industry, setIndustry] = useState<CareerIndustry | '全部'>('全部');
  const [interviewTarget, setInterviewTarget] = useState<CareerItem | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const notices = useMemo(() => listCampusNotices(campusId), [rev, campusId]);
  const roomRequests = useMemo(
    () => (role === 'teacher' ? listPendingRoomRequests(campusId) : []),
    [rev, role, campusId],
  );

  const publishNotice = () => {
    const res = publishCampusNotice({ campusId, title: noticeTitle, dept: noticeDept });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setNoticeTitle('');
      bump();
    }
  };

  const reviewRoom = (recordId: string, approved: boolean) => {
    const res = reviewRoomRequest(recordId, approved);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  /* ------------------------------ 资料 / 课表 ------------------------------ */
  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState({ title: '', course: '', type: 'PDF' });
  const [slotDetail, setSlotDetail] = useState<TimetableSlot | null>(null);
  const [visibleSlots, setVisibleSlots] = useState<TimetableSlot[]>(slots);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);

  const [joined, setJoined] = useState<Record<string, boolean>>({});
  const joinedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    careers.forEach((c) => {
      map[c.id] = isCareerJoined(c.id);
    });
    return map;
  }, [rev]);

  const onAiPick = () => setPickerOpen(true);

  const runPick = async () => {
    const q = pickPrompt.trim();
    if (!q) {
      toast('先写下你的选课需求，AI 再匹配', 'info');
      return;
    }
    const seq = pickSeqRef.current + 1;
    pickSeqRef.current = seq;
    setPickLoading(true);
    setPickText('');
    try {
      const [advice, matched] = await Promise.all([chat(q), matchCourse(q)]);
      if (seq !== pickSeqRef.current) return;
      setPickText(advice.text);
      setPickCourses(matched.courses.length ? matched.courses : courses.slice(0, 3));
    } catch {
      if (seq !== pickSeqRef.current) return;
      setPickText('AI 正在整理课程数据，先为你列出热度最高的三门课。');
      setPickCourses(courses.slice(0, 3));
    } finally {
      if (seq === pickSeqRef.current) setPickLoading(false);
    }
  };

  const onGenerateGuide = async (course: Course) => {
    const seq = guideSeqRef.current + 1;
    guideSeqRef.current = seq;
    setGuideTarget(course);
    setGuideText('');
    setGuideTip('');
    setGuideLoading(true);
    try {
      const res = await polishText(course.aiGuide, 'course');
      if (seq !== guideSeqRef.current) return;
      setGuideText(res.text);
      setGuideTip(res.tip);
    } catch {
      if (seq === guideSeqRef.current) setGuideText(course.aiGuide);
    } finally {
      if (seq === guideSeqRef.current) setGuideLoading(false);
    }
  };

  const onPolishGuide = async () => {
    if (!writeDraft.trim()) {
      toast('先写几句真实体验，AI 再帮你润色', 'info');
      return;
    }
    const seq = writeSeqRef.current + 1;
    writeSeqRef.current = seq;
    setWriteLoading(true);
    try {
      const res = await polishText(writeDraft, 'course');
      if (seq !== writeSeqRef.current) return;
      setWriteDraft(res.text);
      setWriteTip(res.tip);
    } finally {
      if (seq === writeSeqRef.current) setWriteLoading(false);
    }
  };

  const submitGuide = () => {
    if (!writeTarget) return;
    const res = addCourseGuide(writeTarget.id, writeDraft);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setWriteTarget(null);
      setWriteDraft('');
      setWriteTip('');
      bump();
    }
  };

  const submitAdvice = () => {
    if (!adviceTarget) return;
    const res = addPrivateAdvice(adviceTarget.id, adviceText);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setAdviceText('');
      setAdviceTarget(null);
      bump();
    }
  };

  const onClaim = (course: Course) => {
    const res = claimCourse(course.id);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onAdopt = (course: Course, adviceId: string) => {
    const res = adoptAdvice(course.id, adviceId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onJoin = (career: CareerItem) => {
    const res = joinCareerTalk(career);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setJoined((prev) => ({ ...prev, [career.id]: true }));
      bump();
    }
  };

  const onApply = (career: CareerItem) => {
    const res = applyJob(career);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onAdvance = (recordId: string) => {
    const res = advanceApplication(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onKaoyan = () => {
    const res = kaoyanCheckIn();
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onJoinAudit = (slot: TimetableSlot) => {
    const res = joinAuditGroup(slot);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onDownload = (item: ResourceItem & { recordId: string }) => {
    const res = downloadResource(item.recordId);
    toast(`${res.message} · ${item.title}`, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const submitUpload = () => {
    if (isGuest()) {
      toast('登录后可上传资料', 'error');
      return;
    }
    if (uploadFiles.length > 0) {
      const picked = uploadFiles.slice(0, 12);
      picked.forEach((file) => {
        const base = file.name.replace(/\.[^.]+$/, '');
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        const type =
          ext === 'pdf' ? 'PDF' : ext === 'zip' || ext === 'rar' ? 'ZIP' : ext === 'ppt' || ext === 'pptx' ? 'PPT' : 'DOCX';
        const size = file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `${Math.round(file.size / 1024)} KB`;
        const rec = addRecord(
          'resource',
          {
            title: form.title.trim() ? `${form.title.trim()} · ${base}` : base,
            course: form.course.trim() || '通识课程',
            type,
            size,
            uploader: currentUser().name,
            downloads: 0,
            desc: '同学们上传的真实资料文件',
            createdAt: new Date().toISOString(),
          },
          currentUser().homeCampusId,
        );
        registerResourceBlob(rec.id, URL.createObjectURL(file));
      });
      toast(`已批量上传 ${picked.length} 份资料，被下载时可获得 20% 积分分成`, 'success');
      setUploadFiles([]);
      setUploadOpen(false);
      setForm({ title: '', course: '', type: 'PDF' });
      bump();
      return;
    }
    if (!form.title.trim()) {
      toast('请填写资料标题或选择真实文件', 'error');
      return;
    }
    addRecord(
      'resource',
      {
        title: form.title.trim(),
        course: form.course.trim() || '通识课程',
        type: form.type,
        size: '—',
        uploader: currentUser().name,
        downloads: 0,
        desc: '同学们上传的资料',
        createdAt: new Date().toISOString(),
      },
      currentUser().homeCampusId,
    );
    toast('资料已上传，被下载时可获得 20% 积分分成', 'success');
    setUploadOpen(false);
    setForm({ title: '', course: '', type: 'PDF' });
    bump();
  };

  const filteredTalks = careers.filter(
    (c) =>
      c.type === 'talk' &&
      (careerCampus === 'all' || c.campusId === careerCampus) &&
      (industry === '全部' || c.industry === industry),
  );
  const filteredJobs = careers.filter(
    (c) => c.type === 'job' && (industry === '全部' || c.industry === industry),
  );
  const appliedIds = new Set(applications.map((a) => a.careerId));

  return (
    <div className="pb-6">
      <BackHeader
        title="学业成长"
        subtitle="课程百科 · 考研校招 · 资料共享 · 课表旁听"
        onBack={() => navigate(-1)}
      />

      <div className="px-3 pt-2">
        <Segmented<AcademicsTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'courses', label: '课程百科', badge: courses.length },
            { value: 'career', label: '考研校招', badge: careers.length },
            { value: 'resources', label: '资料共享', badge: resources.length },
            { value: 'timetable', label: '课表旁听' },
          ]}
        />

        {tab === 'courses' && (
          <div className="mt-2.5">
            <div className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#EAF3FB] to-white px-3 py-2">
              <p className="min-w-0 flex-1 text-[10px] leading-snug text-ink-500">
                三赢课程百科：只呈现考核结构、教学风格光谱与适配人群 · 不打星、不避雷
              </p>
              <button
                onClick={onAiPick}
                className="flex shrink-0 items-center gap-1 rounded-lg hohai-gradient px-2.5 py-1.5 text-[10px] font-semibold text-white active:scale-95"
              >
                <Sparkles size={11} />
                AI 帮我选课
              </button>
            </div>

            {role === 'teacher' && (
              <Card className="mt-2 border-hohai-100 bg-gradient-to-br from-[#F0F7FD] to-white p-3">
                <button
                  onClick={() => setWorkbenchOpen((v) => !v)}
                  className="flex w-full items-center justify-between"
                >
                  <span className="flex items-center gap-1.5 text-[12px] font-bold text-hohai-800">
                    <BadgeCheck size={14} className="text-hohai-600" />
                    教师工作台 · {user.name}
                  </span>
                  <span className="rounded-full bg-hohai-700 px-2 py-[2px] text-[9px] font-semibold text-white">
                    {teacher.pendingAdvice} 条待阅
                  </span>
                </button>
                <div className="mt-2 grid grid-cols-3 gap-1.5">
                  {[
                    { k: '私密建议', v: String(teacher.totalAdvice) },
                    { k: '待阅采纳', v: String(teacher.pendingAdvice) },
                    { k: '已认领课程', v: `${teacher.claimed}/${teacher.courses.length}` },
                  ].map((s) => (
                    <span key={s.k} className="rounded-xl bg-white/85 px-1.5 py-1.5 text-center">
                      <span className="tnum block text-[15px] font-black leading-none text-hohai-700">{s.v}</span>
                      <span className="mt-0.5 block text-[8px] leading-none text-ink-400">{s.k}</span>
                    </span>
                  ))}
                </div>

                {workbenchOpen && (
                  <>
                    <div className="mt-2 space-y-1.5">
                      {teacher.courses
                        .filter((c) => c.feedbacksJson.length > 0)
                        .map((c) => (
                          <div key={c.id} className="rounded-xl bg-white px-2.5 py-2">
                            <div className="flex items-center justify-between">
                              <span className="truncate text-[10.5px] font-semibold text-ink-700">{c.name}</span>
                              <span className="shrink-0 text-[8.5px] text-ink-400">
                                {c.feedbacksJson.length} 条 · 仅教师可见
                              </span>
                            </div>
                            {c.feedbacksJson.slice(0, 2).map((a) => (
                              <div key={a.id} className="mt-1.5 rounded-lg bg-hohai-50/70 px-2 py-1.5">
                                <p className="text-[9.5px] leading-relaxed text-ink-600">{a.content}</p>
                                <div className="mt-1 flex items-center justify-between">
                                  <span className="text-[8px] text-ink-300">{formatRelative(a.createdAt)}</span>
                                  {a.adopted ? (
                                    <Tag color="#0E9F6E" bg="#ECFDF5">
                                      已阅采纳
                                    </Tag>
                                  ) : (
                                    <button
                                      onClick={() => onAdopt(c, a.id)}
                                      className="rounded-md bg-[#ECFDF5] px-2 py-[3px] text-[8.5px] font-semibold text-[#0E6B4F] active:scale-95"
                                    >
                                      已阅采纳
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>

                    <div className="mt-2 rounded-xl bg-white px-2.5 py-2">
                      <div className="text-[9.5px] font-semibold text-ink-600">认领课程导览</div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {teacher.unclaimed.length === 0 ? (
                          <span className="text-[8.5px] text-ink-300">全部课程均已认领</span>
                        ) : (
                          teacher.unclaimed.map((c) => (
                            <button
                              key={c.id}
                              onClick={() => onClaim(c)}
                              className="rounded-full bg-hohai-50 px-2 py-1 text-[8.5px] font-semibold text-hohai-700 active:scale-95"
                            >
                              认领 {c.name}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    <div className="mt-2 rounded-xl bg-white px-2.5 py-2">
                      <div className="flex items-center justify-between">
                        <div className="text-[9.5px] font-semibold text-ink-600">空教室借用审批</div>
                        <span className="text-[8.5px] text-ink-400">{roomRequests.length} 条待处理</span>
                      </div>
                      {roomRequests.length === 0 ? (
                        <p className="mt-1 text-[8.5px] text-ink-300">本校区暂无待审批申请</p>
                      ) : (
                        <div className="mt-1.5 space-y-1.5">
                          {roomRequests.slice(0, 3).map((r) => (
                            <div key={r.recordId} className="flex items-center gap-1.5">
                              <span className="min-w-0 flex-1 truncate text-[9px] text-ink-700">
                                {r.room} · {r.applicant}
                              </span>
                              <button
                                onClick={() => reviewRoom(r.recordId, true)}
                                className="shrink-0 rounded bg-[#ECFDF5] px-1.5 py-[2px] text-[8px] font-bold text-[#0E6B4F] active:scale-95"
                              >
                                批准
                              </button>
                              <button
                                onClick={() => reviewRoom(r.recordId, false)}
                                className="shrink-0 rounded bg-[#FFF1F2] px-1.5 py-[2px] text-[8px] font-bold text-danger active:scale-95"
                              >
                                驳回
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-2 rounded-xl bg-white px-2.5 py-2">
                      <div className="flex items-center justify-between">
                        <div className="text-[9.5px] font-semibold text-ink-600">发布院级教学通知</div>
                        <span className="text-[8px] text-ink-300">同步首页 / 奥蓝公告栏</span>
                      </div>
                      <div className="mt-1.5 flex gap-1.5">
                        <input
                          value={noticeDept}
                          onChange={(e) => setNoticeDept(e.target.value)}
                          placeholder="学院 / 部门"
                          className={cn(inputClass, 'h-7 w-[86px] shrink-0 px-2 text-[9px]')}
                        />
                        <input
                          value={noticeTitle}
                          onChange={(e) => setNoticeTitle(e.target.value)}
                          placeholder="通知标题"
                          className={cn(inputClass, 'h-7 min-w-0 flex-1 px-2 text-[9px]')}
                        />
                        <button
                          onClick={publishNotice}
                          className="shrink-0 rounded-md bg-hohai-700 px-2 text-[9px] font-semibold text-white active:scale-95"
                        >
                          发布
                        </button>
                      </div>
                      <div className="mt-1.5 space-y-1">
                        {notices.slice(0, 2).map((n) => (
                          <div key={n.id} className="truncate text-[8.5px] text-ink-400">
                            · {n.dept} · {n.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </Card>
            )}

            {role === 'teacher' && (
              <div className="mt-2">
                <AolanApprovalList campusId={campusId} />
              </div>
            )}

            <div className="mt-2 space-y-2.5">
              {courses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  expanded={expandId === course.id}
                  role={role}
                  teacherName={user.name}
                  onToggle={() => setExpandId((prev) => (prev === course.id ? null : course.id))}
                  onGenerate={() => {
                    void onGenerateGuide(course);
                  }}
                  onWrite={() => {
                    setWriteDraft('');
                    setWriteTip('');
                    setWriteTarget(course);
                  }}
                  onAdvice={() => {
                    setAdviceText('');
                    setAdviceTarget(course);
                  }}
                  onClaim={() => onClaim(course)}
                  onAdopt={(adviceId) => onAdopt(course, adviceId)}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'career' && (
          <div className="mt-2.5">
            <div className="hohai-gradient overflow-hidden rounded-2xl px-3.5 py-3 text-white shadow-soft">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1 text-[11px] font-semibold text-white/85">
                    <GraduationCap size={13} />
                    考研初试倒计时
                  </div>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="tnum text-[30px] font-black leading-none">{daysToExam()}</span>
                    <span className="text-[10px] text-white/80">
                      {daysToExam() === 0 ? '今日开考 · 12 月 19 日' : '天后 · 12 月 19 日'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={onKaoyan}
                  disabled={checkedIn}
                  className={cn(
                    'rounded-full px-2.5 py-1.5 text-[9.5px] font-semibold active:scale-95',
                    checkedIn ? 'bg-white/20 text-white/80' : 'bg-white text-hohai-700',
                  )}
                >
                  {checkedIn ? '今日已打卡 ✓' : '考研打卡 +5'}
                </button>
              </div>
            </div>

            <SectionHeader
              className="mt-3"
              title="三校区宣讲日历"
              subtitle="默认展示全部校区 · 常州双选会在三食堂前景观大道"
              icon={<MapPin size={13} className="text-hohai-600" />}
            />
            <div className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
              <FilterChip active={careerCampus === 'all'} onClick={() => setCareerCampus('all')}>
                全部校区
              </FilterChip>
              {CAMPUS_TABS.map((c) => (
                <FilterChip key={c.id} active={careerCampus === c.id} onClick={() => setCareerCampus(c.id)}>
                  {c.label}
                </FilterChip>
              ))}
            </div>

            <div className="mt-2 space-y-2">
              {filteredTalks.map((item) => (
                <CareerCard
                  key={item.id}
                  item={item}
                  joined={Boolean(joined[item.id] ?? joinedMap[item.id])}
                  applied={appliedIds.has(item.id)}
                  onJoin={() => onJoin(item)}
                  onApply={() => onApply(item)}
                  onInterview={() => setInterviewTarget(item)}
                />
              ))}
            </div>

            <SectionHeader
              className="mt-3"
              title="河海行业专场"
              subtitle="按行业筛选岗位与宣讲，三校区统一口径"
              icon={<BriefcaseBusiness size={13} className="text-[#92600A]" />}
            />
            <div className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
              <FilterChip active={industry === '全部'} onClick={() => setIndustry('全部')}>
                全部行业
              </FilterChip>
              {CAREER_INDUSTRIES.map((t) => (
                <FilterChip key={t} active={industry === t} onClick={() => setIndustry(t)}>
                  {t}
                </FilterChip>
              ))}
            </div>

            <div className="mt-2 space-y-2">
              {filteredJobs.map((item) => (
                <CareerCard
                  key={item.id}
                  item={item}
                  joined={Boolean(joined[item.id] ?? joinedMap[item.id])}
                  applied={appliedIds.has(item.id)}
                  onJoin={() => onJoin(item)}
                  onApply={() => onApply(item)}
                  onInterview={() => setInterviewTarget(item)}
                />
              ))}
            </div>

            <SectionHeader
              className="mt-3"
              title="我的投递看板"
              subtitle="投递后可在看板推进笔试 / 面试 / Offer"
              icon={<Send size={13} className="text-hohai-600" />}
            />
            {applications.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-4 text-center text-[9.5px] text-ink-400">
                还没有投递记录，去上方岗位点击「投递简历」即可加入看板
              </div>
            ) : (
              <div className="space-y-2">
                {applications.map((app) => (
                  <Card key={app.recordId} className="p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-[11px] font-bold text-ink-900">{app.company}</div>
                        <div className="truncate text-[9px] text-ink-400">{app.title}</div>
                      </div>
                      <Tag color="#0A6CA8" bg="#EAF3FB">
                        {JOB_STAGES[app.stage]}
                      </Tag>
                    </div>
                    <div className="mt-1.5">
                      <ProgressBar value={((app.stage + 1) / JOB_STAGES.length) * 100} height={4} />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between">
                      <span className="text-[8px] text-ink-300">更新于 {formatRelative(app.appliedAt)}</span>
                      <button
                        onClick={() => onAdvance(app.recordId)}
                        className="rounded-md bg-hohai-50 px-2 py-[3px] text-[8.5px] font-semibold text-hohai-700 active:scale-95"
                      >
                        推进进度
                      </button>
                    </div>
                  </Card>
                ))}
              </div>
            )}

            <button
              onClick={() => setHistoryOpen(true)}
              className="mt-2 flex w-full items-center gap-1.5 rounded-xl bg-white px-2.5 py-2 text-left shadow-soft active:scale-[0.99]"
            >
              <History size={13} className="shrink-0 text-hohai-600" />
              <span className="min-w-0 flex-1 truncate text-[10.5px] font-semibold text-ink-700">
                历史模拟面记录 · {mockHistory.length} 次
              </span>
              <span className="shrink-0 text-[9px] text-ink-300">查看</span>
            </button>

            <SectionHeader
              className="mt-3"
              title="校友内推面经"              subtitle="来自三校区学长学姐的真实经验"
              icon={<Users size={13} className="text-[#5B21B6]" />}
            />
            <div className="space-y-2">
              {referrals.map((r) => (
                <Card key={r.id} className="p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-ink-900">{r.company}</span>
                    <Tag color="#5B21B6" bg="#F5F3FF">
                      {r.industry}
                    </Tag>
                  </div>
                  <div className="mt-0.5 text-[9px] text-ink-400">
                    {r.name} · {r.channel}
                  </div>
                  <p className="mt-1 rounded-lg bg-[#F5F3FF]/60 px-2 py-1.5 text-[9.5px] leading-relaxed text-ink-600">
                    {r.tips}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        )}

        {tab === 'resources' && (
          <div className="mt-2.5">
            <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#F3F8FC] to-white px-3 py-2">
              <p className="min-w-0 flex-1 text-[9.5px] leading-snug text-ink-500">
                真题笔记 · 每次下载消耗 {RESOURCE_DOWNLOAD_COST} 浪花，其中 20% 分成给上传者
              </p>
              <button
                onClick={() => {
                  if (isGuest()) {
                    toast('请先到「我的」完成统一认证登录', 'error');
                    navigate('/profile');
                    return;
                  }
                  setUploadOpen(true);
                }}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10px] font-semibold text-white active:scale-95"
              >
                <Upload size={11} />
                上传资料
              </button>
            </div>

            <div className="mt-2 space-y-2">
              {resources.map((item) => {
                const meta = RESOURCE_TYPE_META[item.type] ?? { color: '#51677D', bg: '#F1F5F9' };
                const mine = item.uploader === currentUser().name;
                return (
                  <Card key={item.recordId} className="p-3">
                    <div className="flex items-start gap-2.5">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-600">
                        <FileText size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="line-2 text-[12px] font-semibold leading-snug text-ink-800">{item.title}</div>
                        <div className="mt-0.5 truncate text-[9px] text-ink-400">
                          {item.course} · {item.size} · {item.uploader}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between">
                          <span className="flex items-center gap-1.5">
                            <Tag color={meta.color} bg={meta.bg}>
                              {item.type}
                            </Tag>
                            <span className="flex items-center gap-0.5 text-[8.5px] text-ink-400">
                              <Download size={9} />
                              {item.downloads} 次
                            </span>
                          </span>
                          <button
                            onClick={() => onDownload(item)}
                            className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1 text-[9.5px] font-semibold text-white active:scale-95"
                          >
                            <Download size={10} />
                            {mine ? '下载' : `${RESOURCE_DOWNLOAD_COST} 浪花下载`}
                          </button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
            <p className="mt-2 px-1 text-[8.5px] leading-relaxed text-ink-300">
              当前可用浪花 {points} 分 · 上传者收到下载分成后会收到站内通知
            </p>
          </div>
        )}

        {tab === 'timetable' && (
          <div className="mt-2.5">
            <CourseSearchBar onAiPick={onAiPick} onHighlight={setHighlightIds} />
            <div className="mb-2 mt-2 flex items-center justify-between px-1">
              <span className="text-[10px] text-ink-400">点击任意格子查看详情，可一键旁听或加入蹭课组队</span>
              <span className="text-[9px] text-ink-300">{visibleSlots.length} 个节次</span>
            </div>
            <TimetableView
              slots={slots}
              onSelect={setSlotDetail}
              highlightIds={highlightIds}
              onVisibleChange={setVisibleSlots}
            />

            <SectionHeader
              className="mt-3"
              title="公开蹭课组队"
              subtitle="结伴旁听，先到先得"
              icon={<Users size={13} className="text-hohai-600" />}
            />
            <div className="space-y-2">
              {auditGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-4 text-center text-[9.5px] text-ink-400">
                  暂无组队，点击课表格子即可发起
                </div>
              ) : (
                auditGroups.map((g) => (
                  <Card key={g.recordId} className="p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-ink-900">{g.name}</span>
                      <Tag color="#0A6CA8" bg="#EAF3FB">
                        {g.members.length} 人组队
                      </Tag>
                    </div>
                    <div className="mt-0.5 text-[9px] text-ink-400">
                      {g.location} · {g.note}
                    </div>
                  </Card>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* AI 帮我选课 */}
      <Sheet open={pickerOpen} onClose={() => setPickerOpen(false)} title="AI 帮我选课">
        <div className="flex items-start gap-1.5 rounded-xl bg-hohai-50 px-2.5 py-2">
          <Sparkles size={13} className="mt-[1px] shrink-0 text-hohai-600" />
          <p className="text-[10px] leading-snug text-hohai-700">
            说出你的目标与可投入时间，AI 会结合考核结构、教学风格光谱给出中性匹配建议。
          </p>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PICK_EXAMPLES.map((e) => (
            <button
              key={e}
              onClick={() => setPickPrompt(e)}
              className="rounded-full border border-hohai-100 bg-hohai-50 px-2 py-1 text-left text-[9px] text-hohai-700 active:scale-95"
            >
              {e}
            </button>
          ))}
        </div>
        <div className="mt-2 flex items-center gap-1.5">
          <input
            value={pickPrompt}
            onChange={(e) => setPickPrompt(e.target.value)}
            placeholder="例如：想选偏实践、每周 6 小时以内的水利课"
            className={inputClass}
          />
          <button
            onClick={() => void runPick()}
            disabled={pickLoading}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-700 text-white active:scale-95 disabled:opacity-40"
          >
            <Send size={14} />
          </button>
        </div>
        {pickLoading && <p className="mt-2 text-[10px] text-ink-400">AI 正在比对课程光谱与考核结构…</p>}
        {pickText && !pickLoading && (
          <p className="mt-2 whitespace-pre-line rounded-xl bg-hohai-50/70 px-2.5 py-2 text-[10.5px] leading-relaxed text-ink-700">
            {pickText}
          </p>
        )}
        {pickCourses.length > 0 && !pickLoading && (
          <div className="mt-2 space-y-1.5">
            {pickCourses.map((c) => (
              <div key={c.id} className="rounded-xl border border-hohai-100 px-2.5 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-bold text-ink-800">{c.name}</span>
                  <Tag color="#0E6B4F" bg="#ECFDF5">
                    实践 {c.styleSpectrum.practice}%
                  </Tag>
                </div>
                <div className="mt-0.5 text-[8.5px] text-ink-400">
                  {c.teacher} · 平时 {c.assessment.usual}% / 期中 {c.assessment.mid}% / 期末 {c.assessment.final}% · 每周约{' '}
                  {c.weeklyHours} 小时
                </div>
              </div>
            ))}
          </div>
        )}
        <PrimaryButton className="mt-3 w-full" variant="soft" onClick={() => setAiOpen(true)} icon={<Bot size={13} />}>
          继续问 AI 百事通
        </PrimaryButton>
      </Sheet>

      {/* AI 中性攻略 */}
      <Sheet
        open={Boolean(guideTarget)}
        onClose={() => {
          guideSeqRef.current += 1;
          setGuideTarget(null);
        }}
        title={`AI 润色通关攻略 · ${guideTarget?.name ?? ''}`}
      >
        <div className="flex items-start gap-1.5 rounded-xl bg-hohai-50 px-2.5 py-2">
          <BadgeCheck size={13} className="mt-[1px] shrink-0 text-hohai-600" />
          <p className="text-[10px] leading-snug text-hohai-700">秉承「实事求是」校训 · AI 已为您提炼客观建议</p>
        </div>
        <div className="mt-2 rounded-xl border border-hohai-100 p-3">
          {guideLoading ? (
            <p className="text-[10.5px] text-ink-400">AI 正在按「课堂风格—适配人群—学习建议」提炼…</p>
          ) : (
            <p className="whitespace-pre-line text-[11px] leading-relaxed text-ink-700">{guideText}</p>
          )}
        </div>
        {guideTip && !guideLoading && <p className="mt-1.5 text-[9px] leading-relaxed text-ink-400">{guideTip}</p>}
        <PrimaryButton className="mt-3 w-full" variant="soft" onClick={() => setGuideTarget(null)}>
          我知道了
        </PrimaryButton>
      </Sheet>

      {/* 写通关攻略 */}
      <Sheet
        open={Boolean(writeTarget)}
        onClose={() => {
          writeSeqRef.current += 1;
          setWriteTarget(null);
        }}
        title={`写通关攻略 · ${writeTarget?.name ?? ''}`}
        footer={
          <PrimaryButton className="w-full" icon={<Send size={13} />} onClick={submitGuide}>
            发布攻略 · 奖励 +15 浪花
          </PrimaryButton>
        }
      >
        <p className="rounded-lg bg-[#F5F3FF] px-2.5 py-2 text-[10px] leading-relaxed text-[#5B21B6]">
          秉承「实事求是」校训：先写下真实感受，再用 AI 去情绪润色，最终以客观、可执行的攻略帮助同学。
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <button
            onClick={() => setWriteDraft(COMPLAINT_SAMPLE)}
            className="rounded-full border border-[#FECDD3] bg-[#FFF1F2] px-2 py-1 text-[9px] font-semibold text-[#BE123C] active:scale-95"
          >
            一键填入吐槽示例
          </button>
          <button
            onClick={() => void onPolishGuide()}
            disabled={writeLoading}
            className="flex items-center gap-1 rounded-full bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95 disabled:opacity-50"
          >
            <Sparkles size={10} />
            {writeLoading ? 'AI 润色中…' : 'AI 去情绪润色'}
          </button>
        </div>
        <Field label="攻略内容" hint="提交后同学可见，教师亦可参考">
          <textarea
            rows={6}
            value={writeDraft}
            onChange={(e) => setWriteDraft(e.target.value)}
            placeholder="例如：这门课的考核结构是…，我的复习节奏是…"
            className={cn(inputClass, 'mt-1.5 resize-none')}
          />
        </Field>
        {writeTip && <p className="mt-1.5 text-[9px] leading-relaxed text-ink-400">{writeTip}</p>}
      </Sheet>

      {/* 匿名私密建议 */}
      <Sheet
        open={Boolean(adviceTarget)}
        onClose={() => setAdviceTarget(null)}
        title={`匿名私密建议 · ${adviceTarget?.name ?? ''}`}
        footer={
          <PrimaryButton className="w-full" icon={<Lock size={13} />} onClick={submitAdvice}>
            匿名送达教师
          </PrimaryButton>
        }
      >
        <p className="mb-2 rounded-lg bg-[#F5F3FF] px-2.5 py-2 text-[10px] leading-relaxed text-[#5B21B6]">
          建议仅授课教师可见，不公开展示、不打分也不避雷。请基于真实课堂体验提出可执行建议。
        </p>
        <Field label="建议内容" hint="仅老师可见">
          <textarea
            rows={5}
            value={adviceText}
            onChange={(e) => setAdviceText(e.target.value)}
            placeholder="例如：希望课件提前一天上传，方便预习对照。"
            className={cn(inputClass, 'resize-none')}
          />
        </Field>
      </Sheet>

      {/* 上传资料 */}
      <Sheet
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="上传资料"
        footer={
          <PrimaryButton className="w-full" icon={<Upload size={13} />} onClick={submitUpload}>
            确认上传
          </PrimaryButton>
        }
      >
        <div className="space-y-2.5">
          <Field label="真实文件（可多选）" hint="最多 12 份，自动识别文件名 / 格式 / 大小">
            <input
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar"
              onChange={(e) => setUploadFiles(Array.from(e.target.files ?? []).slice(0, 12))}
              className="w-full rounded-lg border border-hohai-100 bg-white px-2 py-1.5 text-[9px] text-ink-500"
            />
            {uploadFiles.length > 0 && (
              <div className="mt-1.5 space-y-1">
                {uploadFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${file.size}-${index}`}
                    className="flex items-center gap-1.5 rounded-lg bg-hohai-50/70 px-2 py-1 text-[8.5px] text-ink-500"
                  >
                    <span className="min-w-0 flex-1 truncate">{file.name}</span>
                    <span className="shrink-0 text-ink-300">{Math.max(1, Math.round(file.size / 1024))} KB</span>
                    <button
                      onClick={() => setUploadFiles((prev) => prev.filter((_, idx) => idx !== index))}
                      className="shrink-0 text-ink-300 active:scale-90"
                      aria-label={`移除 ${file.name}`}
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Field>
          <Field label="资料标题">
            <input
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="如：水力学 2025 秋期末真题"
              className={inputClass}
            />
          </Field>
          <Field label="所属课程" hint="可留空">
            <input
              value={form.course}
              onChange={(e) => setForm((f) => ({ ...f, course: e.target.value }))}
              placeholder="如：水力学"
              className={inputClass}
            />
          </Field>
          <Field label="资料类型">
            <div className="flex gap-1.5">
              {RESOURCE_TYPES.map((t) => (
                <button
                  key={t}
                  onClick={() => setForm((f) => ({ ...f, type: t }))}
                  className={cn(
                    'flex-1 rounded-lg py-1.5 text-[10.5px] font-semibold active:scale-95',
                    form.type === t ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </Field>
          <p className="text-[9px] leading-relaxed text-ink-400">
            上传后其他同学每次下载消耗 {RESOURCE_DOWNLOAD_COST} 浪花，其中 20% 会分成给你。
          </p>
        </div>
      </Sheet>

      {/* 课表详情 */}
      <Sheet open={Boolean(slotDetail)} onClose={() => setSlotDetail(null)} title={slotDetail?.name ?? ''}>
        {slotDetail && (
          <>
            <div className="space-y-1.5 rounded-xl bg-hohai-50/70 p-3 text-[10.5px] text-ink-600">
              <div className="flex items-center justify-between">
                <span className="text-ink-400">任课教师</span>
                <span className="font-medium text-ink-700">{slotDetail.teacher}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">上课周次</span>
                <span className="font-medium text-ink-700">{slotDetail.weeks}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">上课地点</span>
                <span className="font-medium text-ink-700">{slotDetail.location}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-400">上课节次</span>
                <span className="font-medium text-ink-700">
                  {WEEKDAYS[slotDetail.weekday - 1]} 第 {slotDetail.startSlot}-{slotDetail.endSlot} 节 ·{' '}
                  {SLOT_TIMES[slotDetail.startSlot - 1]} 起
                </span>
              </div>
            </div>
            <p className="mt-2 text-[9.5px] leading-relaxed text-ink-400">旁听不占学分，请提前与任课教师确认座位。</p>
            {slotDetail.slotType === 'course' ? (
              <button
                onClick={() => {
                  onJoinAudit(slotDetail);
                  setSlotDetail(null);
                }}
                className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.98]"
              >
                <Users size={13} />
                加入蹭课组队
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-hohai-50 px-3 py-2 text-center text-[9.5px] text-ink-400">
                该节次为宣讲会 / 社团 / 考试，不参与蹭课组队
              </p>
            )}
          </>
        )}
      </Sheet>

      <MockInterview item={interviewTarget} onClose={() => setInterviewTarget(null)} toast={toast} />

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="历史模拟面记录">
        {mockHistory.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-5 text-center text-[9.5px] text-ink-400">
            还没有模拟面记录，去岗位卡点「AI模拟面」练一场
          </div>
        ) : (
          <div className="space-y-2">
            {mockHistory.map((h) => (
              <div key={h.recordId} className="rounded-xl border border-hohai-100 px-2.5 py-2">
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate text-[11px] font-bold text-ink-900">{h.company}</span>
                  <span className="tnum shrink-0 rounded-full bg-hohai-50 px-2 py-[2px] text-[9px] font-bold text-hohai-700">
                    {h.score}%
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[9px] text-ink-400">
                  {h.title} · {h.industry} · {formatRelative(h.createdAt)}
                </div>
                <p className="mt-1 line-2 text-[9.5px] leading-relaxed text-ink-500">{h.highlight}</p>
              </div>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'shrink-0 rounded-full border px-2.5 py-1 text-[9.5px] font-medium active:scale-95',
        active ? 'border-hohai-600 bg-hohai-700 text-white' : 'border-hohai-100 bg-white text-ink-500',
      )}
    >
      {children}
    </button>
  );
}

function CourseCard({
  course,
  expanded,
  role,
  onToggle,
  onGenerate,
  onWrite,
  onAdvice,
  onClaim,
  onAdopt,
  teacherName,
}: {
  course: Course;
  expanded: boolean;
  role: SessionRole;
  teacherName: string;
  onToggle: () => void;
  onGenerate: () => void;
  onWrite: () => void;
  onAdvice: () => void;
  onClaim: () => void;
  onAdopt: (adviceId: string) => void;
}) {
  const { usual, mid, final: finalPct } = course.assessment;
  const { theory, practice } = course.styleSpectrum;
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="text-[13.5px] font-bold text-ink-900">{course.name}</span>
            {course.claimed ? (
              <Tag color="#0E9F6E" bg="#ECFDF5">
                <BadgeCheck size={10} />
                教师已认领
              </Tag>
            ) : (
              <Tag color="#7B8FA3" bg="#F1F5F9">
                待认领
              </Tag>
            )}
          </div>
          <div className="mt-0.5 truncate text-[9.5px] text-ink-400">
            {course.teacher} · {course.code} · {course.college} · {course.credits} 学分
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-hohai-50 px-1.5 py-[2px] text-[8.5px] text-hohai-600">热度 {course.heat}</span>
      </div>

      <div className="mt-2 flex items-center justify-between text-[9px] text-ink-400">
        <span>考核结构</span>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1">
            <i className="h-1.5 w-1.5 rounded-full bg-hohai-500" />
            平时 {usual}%
          </span>
          <span className="flex items-center gap-1">
            <i className="h-1.5 w-1.5 rounded-full bg-warn" />
            期中 {mid}%
          </span>
          <span className="flex items-center gap-1">
            <i className="h-1.5 w-1.5 rounded-full bg-danger" />
            期末 {finalPct}%
          </span>
        </span>
      </div>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-hohai-100">
        <div style={{ width: `${usual}%`, background: '#0B84C0' }} />
        <div style={{ width: `${mid}%`, background: '#F59E0B' }} />
        <div style={{ width: `${finalPct}%`, background: '#F43F5E' }} />
      </div>

      <div className="mt-2 rounded-xl bg-hohai-50/60 px-2 py-1.5">
        <div className="flex items-center justify-between text-[8.5px] text-ink-400">
          <span>理论 {theory}%</span>
          <span className="font-semibold text-ink-500">
            教学风格光谱 · 每周约 {course.weeklyHours} 小时
          </span>
          <span>实践 {practice}%</span>
        </div>
        <div className="mt-1 flex h-1.5 overflow-hidden rounded-full bg-[#E4F0F9]">
          <div style={{ width: `${theory}%`, background: '#0A6CA8' }} />
          <div style={{ width: `${practice}%`, background: '#0E9F6E' }} />
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {course.styleTags.map((t) => (
          <Tag key={t} color="#51677D" bg="#F1F5F9">
            {t}
          </Tag>
        ))}
        {course.fitTags.map((t) => (
          <Tag key={t} color="#0E6B4F" bg="#ECFDF5">
            ＋{t}
          </Tag>
        ))}
      </div>

      <div className="mt-2 rounded-xl bg-hohai-50/70 p-2">
        <div className="flex items-center gap-1 text-[10px] font-semibold text-hohai-700">
          <Sparkles size={11} />
          ✨ AI 润色通关攻略
        </div>
        <p className="line-3 mt-1 text-[10px] leading-relaxed text-ink-500">{course.aiGuide}</p>
        {course.guides.length > 0 && (
          <div className="mt-1.5 space-y-1 border-t border-white/80 pt-1.5">
            {course.guides.slice(0, 2).map((g) => (
              <div key={g.id} className="rounded-lg bg-white/80 px-2 py-1.5">
                <p className="text-[9px] leading-relaxed text-ink-600">{g.content}</p>
                <div className="mt-0.5 text-[7.5px] text-ink-300">
                  {g.authorName} · {formatRelative(g.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="mt-1.5 text-[8.5px] text-ink-300">上课时间 · {course.slotText}</div>

      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={onGenerate}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-hohai-50 py-1.5 text-[10px] font-semibold text-hohai-700 active:scale-[0.98]"
        >
          <Bot size={11} />
          AI 生成攻略
        </button>
        <button
          onClick={onWrite}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#FFF7E6] py-1.5 text-[10px] font-semibold text-[#92600A] active:scale-[0.98]"
        >
          <MessageSquare size={11} />
          写通关攻略
        </button>
        <button
          onClick={onAdvice}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#F5F3FF] py-1.5 text-[10px] font-semibold text-[#5B21B6] active:scale-[0.98]"
        >
          <Lock size={11} />
          匿名建议
        </button>
      </div>

      {role === 'teacher' && course.teacher === teacherName && course.feedbacksJson.length > 0 && (
        <div className="mt-2 rounded-xl border border-dashed border-hohai-200 bg-white p-2">
          <div className="flex items-center justify-between gap-1">
            <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-ink-600">
              教师工作台 · 私密建议 {course.feedbacksJson.length} 条
            </span>
            <button
              onClick={onToggle}
              className="rounded-md bg-hohai-50 px-2 py-1 text-[9px] font-semibold text-hohai-700 active:scale-95"
            >
              {expanded ? '收起' : '展开'}
            </button>
          </div>
          {expanded && (
            <div className="mt-1.5 space-y-1.5">
              {course.feedbacksJson.map((a) => (
                <div key={a.id} className="rounded-lg bg-hohai-50/60 px-2 py-1.5">
                  <p className="text-[10px] leading-relaxed text-ink-600">{a.content}</p>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[8.5px] text-ink-300">{formatRelative(a.createdAt)} · 仅教师可见</span>
                    {a.adopted ? (
                      <Tag color="#0E9F6E" bg="#ECFDF5">
                        已阅采纳
                      </Tag>
                    ) : (
                      <button
                        onClick={() => onAdopt(a.id)}
                        className="rounded-md bg-[#ECFDF5] px-2 py-[3px] text-[9px] font-semibold text-[#0E6B4F] active:scale-95"
                      >
                        已阅采纳
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {role === 'teacher' && !course.claimed && (
        <button
          onClick={onClaim}
          className="mt-2 w-full rounded-lg border border-dashed border-hohai-200 py-1.5 text-[9px] font-semibold text-hohai-600 active:scale-[0.99]"
        >
          教师认领这门课 →
        </button>
      )}
    </Card>
  );
}

function CareerCard({
  item,
  joined,
  applied,
  onJoin,
  onApply,
  onInterview,
}: {
  item: CareerItem;
  joined: boolean;
  applied: boolean;
  onJoin: () => void;
  onApply: () => void;
  onInterview: () => void;
}) {
  const isTalk = item.type === 'talk';
  return (
    <Card className="p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
              isTalk ? 'bg-[#EAF3FB] text-hohai-600' : 'bg-[#FFF7E6] text-[#92600A]',
            )}
          >
            {isTalk ? <Users size={15} /> : <BriefcaseBusiness size={15} />}
          </span>
          <div className="min-w-0">
            <div className="truncate text-[12.5px] font-bold text-ink-900">{item.company}</div>
            <div className="truncate text-[9.5px] text-ink-400">{item.title}</div>
          </div>
        </div>
        <Tag color={isTalk ? '#0A6CA8' : '#92600A'} bg={isTalk ? '#EAF3FB' : '#FFF7E6'}>
          {isTalk ? '宣讲会' : '校招岗位'}
        </Tag>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-y-1 text-[9.5px] text-ink-500">
        <span className="flex items-center gap-1">
          <Clock size={10} className="shrink-0 text-hohai-400" />
          {item.time}
        </span>
        <span className="flex items-center gap-1">
          <MapPin size={10} className="shrink-0 text-hohai-400" />
          <span className="truncate">{item.place}</span>
        </span>
        <span className="flex items-center gap-1">
          <Wallet size={10} className="shrink-0 text-hohai-400" />
          {item.salary}
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays size={10} className="shrink-0 text-hohai-400" />
          截止 {item.deadline}
        </span>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-1">
        <Tag color="#5B21B6" bg="#F5F3FF">
          {item.industry}
        </Tag>
        {item.tags.map((t) => (
          <Tag key={t} color="#51677D" bg="#F1F5F9">
            {t}
          </Tag>
        ))}
        <button
          onClick={onInterview}
          className="ml-auto flex shrink-0 items-center gap-1 rounded-full border border-hohai-100 bg-white px-2 py-[3px] text-[9px] font-semibold text-hohai-700 active:scale-95"
        >
          <Sparkles size={10} />
          AI模拟面
        </button>
      </div>

      <div className="mt-2 flex gap-2">
        {isTalk && (
          <button
            onClick={onJoin}
            disabled={joined}
            className={cn(
              'flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-semibold active:scale-[0.98]',
              joined ? 'bg-[#ECFDF5] text-[#0E6B4F]' : 'bg-hohai-700 text-white',
            )}
          >
            {joined ? <Check size={12} /> : <CalendarDays size={12} />}
            {joined ? '已加入课表' : '加入我的课表'}
          </button>
        )}
        {!isTalk && (
          <button
            onClick={onApply}
            disabled={applied}
            className={cn(
              'flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-semibold active:scale-[0.98]',
              applied ? 'bg-[#F5F3FF] text-[#5B21B6]' : 'bg-[#C8A24A] text-white',
            )}
          >
            {applied ? <Check size={12} /> : <Send size={12} />}
            {applied ? '已投递' : '投递简历'}
          </button>
        )}
      </div>
    </Card>
  );
}
