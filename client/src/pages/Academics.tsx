import { useMemo, useState } from 'react';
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
  Lock,
  MapPin,
  Sparkles,
  Upload,
  Users,
  Wallet,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  Field,
  PrimaryButton,
  SectionHeader,
  Segmented,
  Sheet,
  Tag,
  inputClass,
} from '../components/ui';
import { TimetableView } from '../components/TimetableView';
import { useApp } from '../store/AppProvider';
import { SLOT_TIMES, WEEKDAYS } from '../shared/constants';
import { cn, formatRelative } from '../shared/utils';
import { polishText } from '../services/aiClient';
import {
  addPrivateAdvice,
  addRecord,
  adoptAdvice,
  claimCourse,
  currentUser,
  downloadResource,
  isCareerJoined,
  joinCareerTalk,
  listCareer,
  listCourses,
  listResources,
  listTimetable,
} from '../services/dataService';
import type { CareerItem, Course, ResourceItem, SessionRole, TimetableSlot } from '../shared/types';

type AcademicsTab = 'courses' | 'career' | 'resources' | 'timetable';

const TAB_KEYS: AcademicsTab[] = ['courses', 'career', 'resources', 'timetable'];

const RESOURCE_TYPES = ['PDF', 'DOCX', 'ZIP', 'PPT'];

const RESOURCE_TYPE_META: Record<string, { color: string; bg: string }> = {
  PDF: { color: '#BE123C', bg: '#FFF1F2' },
  DOCX: { color: '#0A6CA8', bg: '#EAF3FB' },
  ZIP: { color: '#92600A', bg: '#FFF7E6' },
  PPT: { color: '#B45309', bg: '#FFF7ED' },
};

function daysToExam(): number {
  const now = new Date();
  let exam = new Date(now.getFullYear(), 11, 19);
  if (exam.getTime() < now.getTime()) exam = new Date(now.getFullYear() + 1, 11, 19);
  return Math.max(0, Math.ceil((exam.getTime() - now.getTime()) / 86400000));
}

export function Academics() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { campusId, rev, bump, role, toast, setAiOpen } = useApp();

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

  const [guideTarget, setGuideTarget] = useState<Course | null>(null);
  const [guideText, setGuideText] = useState('');
  const [guideTip, setGuideTip] = useState('');
  const [guideLoading, setGuideLoading] = useState(false);
  const [adviceTarget, setAdviceTarget] = useState<Course | null>(null);
  const [adviceText, setAdviceText] = useState('');
  const [expandId, setExpandId] = useState<string | null>(null);

  const [joined, setJoined] = useState<Record<string, boolean>>({});
  const joinedMap = useMemo(() => {
    const map: Record<string, boolean> = {};
    careers.forEach((c) => {
      map[c.id] = isCareerJoined(c.id);
    });
    return map;
  }, [rev]);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [form, setForm] = useState({ title: '', course: '', type: 'PDF' });

  const [slotDetail, setSlotDetail] = useState<TimetableSlot | null>(null);

  const onAiPick = () => {
    setAiOpen(true);
    toast('AI 已打开 · 可问「哪门课适合我」或「帮我看看考核结构」', 'info');
  };

  const onGenerateGuide = async (course: Course) => {
    setGuideTarget(course);
    setGuideText('');
    setGuideTip('');
    setGuideLoading(true);
    try {
      const res = await polishText(course.aiGuide, 'course');
      setGuideText(res.text);
      setGuideTip(res.tip);
    } catch {
      setGuideText(course.aiGuide);
    } finally {
      setGuideLoading(false);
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

  const onDownload = (item: ResourceItem & { recordId: string }) => {
    const res = downloadResource(item.recordId);
    toast(`${res.message} · ${item.title}`, 'success');
    bump();
  };

  const submitUpload = () => {
    if (!form.title.trim()) {
      toast('请填写资料标题', 'error');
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
      campusId,
    );
    toast('资料已上传，感谢分享给同学', 'success');
    setUploadOpen(false);
    setForm({ title: '', course: '', type: 'PDF' });
    bump();
  };

  const talks = careers.filter((c) => c.type === 'talk');
  const jobs = careers.filter((c) => c.type === 'job');

  return (
    <div className="pb-6">
      <BackHeader
        title="学业中心"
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
                课程百科只呈现客观信息：考核结构、课堂风格与适配人群 · 不打星、不避雷
              </p>
              <button
                onClick={onAiPick}
                className="flex shrink-0 items-center gap-1 rounded-lg hohai-gradient px-2.5 py-1.5 text-[10px] font-semibold text-white active:scale-95"
              >
                <Sparkles size={11} />
                AI 帮选课
              </button>
            </div>

            <div className="mt-2 space-y-2.5">
              {courses.map((course) => (
                <CourseCard
                  key={course.id}
                  course={course}
                  role={role}
                  expanded={expandId === course.id}
                  onToggle={() => setExpandId((prev) => (prev === course.id ? null : course.id))}
                  onGenerate={() => {
                    void onGenerateGuide(course);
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
                    <span className="text-[10px] text-white/80">天后 · 12 月 19 日</span>
                  </div>
                </div>
                <span className="rounded-full bg-white/18 px-2 py-[3px] text-[9px]">
                  {talks.length} 场宣讲会 · {jobs.length} 个岗位
                </span>
              </div>
            </div>

            <SectionHeader
              className="mt-3"
              title="宣讲会"
              subtitle="点击加入我的课表，自动写入对应节次"
              icon={<Users size={13} className="text-hohai-600" />}
            />
            <div className="space-y-2">
              {talks.map((item) => (
                <CareerCard
                  key={item.id}
                  item={item}
                  joined={Boolean(joined[item.id] ?? joinedMap[item.id])}
                  onJoin={() => onJoin(item)}
                />
              ))}
            </div>

            <SectionHeader
              className="mt-3"
              title="校招岗位"
              subtitle="网申截止时间以企业公告为准"
              icon={<BriefcaseBusiness size={13} className="text-[#92600A]" />}
            />
            <div className="space-y-2">
              {jobs.map((item) => (
                <CareerCard
                  key={item.id}
                  item={item}
                  joined={Boolean(joined[item.id] ?? joinedMap[item.id])}
                  onJoin={() => onJoin(item)}
                />
              ))}
            </div>
          </div>
        )}

        {tab === 'resources' && (
          <div className="mt-2.5">
            <div className="flex items-center justify-between rounded-xl bg-gradient-to-r from-[#F3F8FC] to-white px-3 py-2">
              <p className="min-w-0 flex-1 text-[10px] text-ink-500">同学互助资料库 · 下载会实时累计次数</p>
              <button
                onClick={() => setUploadOpen(true)}
                className="flex shrink-0 items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[10px] font-semibold text-white active:scale-95"
              >
                <Upload size={11} />
                上传资料
              </button>
            </div>

            <div className="mt-2 space-y-2">
              {resources.map((item) => {
                const meta = RESOURCE_TYPE_META[item.type] ?? { color: '#51677D', bg: '#F1F5F9' };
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
                              {item.downloads} 次下载
                            </span>
                          </span>
                          <button
                            onClick={() => onDownload(item)}
                            className="flex items-center gap-1 rounded-lg bg-hohai-700 px-2.5 py-1 text-[9.5px] font-semibold text-white active:scale-95"
                          >
                            <Download size={10} />
                            下载
                          </button>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'timetable' && (
          <div className="mt-2.5">
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-[10px] text-ink-400">点击任意格子查看课程详情，可一键旁听</span>
              <span className="text-[9px] text-ink-300">{slots.length} 个节次</span>
            </div>
            <TimetableView slots={slots} onSelect={setSlotDetail} />
          </div>
        )}
      </div>

      <Sheet
        open={Boolean(guideTarget)}
        onClose={() => setGuideTarget(null)}
        title={`AI 中性攻略 · ${guideTarget?.name ?? ''}`}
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
        </div>
      </Sheet>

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
            <button
              onClick={() => {
                toast(`已加入「${slotDetail.name}」旁听，${slotDetail.location}记得提前到场`, 'success');
                setSlotDetail(null);
              }}
              className="mt-3 flex w-full items-center justify-center gap-1 rounded-xl hohai-gradient py-2.5 text-[12px] font-semibold text-white active:scale-[0.98]"
            >
              <Check size={13} />
              旁听这节课
            </button>
          </>
        )}
      </Sheet>
    </div>
  );
}

function CourseCard({
  course,
  role,
  expanded,
  onToggle,
  onGenerate,
  onAdvice,
  onClaim,
  onAdopt,
}: {
  course: Course;
  role: SessionRole;
  expanded: boolean;
  onToggle: () => void;
  onGenerate: () => void;
  onAdvice: () => void;
  onClaim: () => void;
  onAdopt: (adviceId: string) => void;
}) {
  const { usual, mid, final: finalPct } = course.assessment;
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

      <div className="mt-2 flex flex-wrap gap-1">
        {course.styleTags.map((t) => (
          <Tag key={t} color="#51677D" bg="#F1F5F9">
            {t}
          </Tag>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {course.fitTags.map((t) => (
          <Tag key={t} color="#0E6B4F" bg="#ECFDF5">
            ＋{t}
          </Tag>
        ))}
      </div>

      <div className="mt-2 rounded-xl bg-hohai-50/70 p-2">
        <div className="flex items-center gap-1 text-[10px] font-semibold text-hohai-700">
          <Sparkles size={11} />
          AI 中性攻略
        </div>
        <p className="line-3 mt-1 text-[10px] leading-relaxed text-ink-500">{course.aiGuide}</p>
      </div>
      <div className="mt-1.5 text-[8.5px] text-ink-300">上课时间 · {course.slotText}</div>

      <div className="mt-2 flex items-center gap-2">
        <button
          onClick={onGenerate}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-hohai-50 py-1.5 text-[10px] font-semibold text-hohai-700 active:scale-[0.98]"
        >
          <Bot size={11} />
          AI 生成中性攻略
        </button>
        <button
          onClick={onAdvice}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-[#F5F3FF] py-1.5 text-[10px] font-semibold text-[#5B21B6] active:scale-[0.98]"
        >
          <Lock size={11} />
          匿名私密建议
        </button>
      </div>

      {role === 'teacher' && (
        <div className="mt-2 rounded-xl border border-dashed border-hohai-200 bg-white p-2">
          <div className="flex items-center justify-between gap-1">
            <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-ink-600">
              教师工作台 · 私密建议 {course.privateAdvice.length} 条
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              {!course.claimed && (
                <button
                  onClick={onClaim}
                  className="rounded-md bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95"
                >
                  认领课程
                </button>
              )}
              <button
                onClick={onToggle}
                className="rounded-md bg-hohai-50 px-2 py-1 text-[9px] font-semibold text-hohai-700 active:scale-95"
              >
                {expanded ? '收起' : '展开私密建议'}
              </button>
            </div>
          </div>
          {expanded && (
            <div className="mt-1.5 space-y-1.5">
              {course.privateAdvice.length === 0 ? (
                <p className="py-2 text-center text-[9.5px] text-ink-300">暂无匿名建议</p>
              ) : (
                course.privateAdvice.map((a) => (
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
                ))
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

function CareerCard({ item, joined, onJoin }: { item: CareerItem; joined: boolean; onJoin: () => void }) {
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
          薪资 {item.salary}
        </span>
        <span className="flex items-center gap-1">
          <CalendarDays size={10} className="shrink-0 text-hohai-400" />
          截止 {item.deadline}
        </span>
      </div>

      <div className="mt-1.5 flex flex-wrap gap-1">
        {item.tags.map((t) => (
          <Tag key={t} color="#51677D" bg="#F1F5F9">
            {t}
          </Tag>
        ))}
      </div>

      <button
        onClick={onJoin}
        disabled={joined}
        className={cn(
          'mt-2 flex w-full items-center justify-center gap-1 rounded-lg py-1.5 text-[10.5px] font-semibold active:scale-[0.98]',
          joined ? 'bg-[#ECFDF5] text-[#0E6B4F]' : 'bg-hohai-700 text-white',
        )}
      >
        {joined ? <Check size={12} /> : <CalendarDays size={12} />}
        {joined ? '已加入我的课表' : '加入我的课表'}
      </button>
    </Card>
  );
}
