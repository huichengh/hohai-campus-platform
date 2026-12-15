import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Lock,
  Send,
  Users,
  Vote,
} from 'lucide-react';
import { BackHeader, Card, ProgressBar, Segmented, Sheet, Tag, inputClass } from '../components/ui';
import { AttachmentUploader, getAttachmentPreviewUrl } from '../components/AttachmentUploader';
import { useApp } from '../store/AppProvider';
import { cn, formatRelative } from '../shared/utils';
import { registerResourceBlob, triggerResourceDownload } from '../shared/fileDownload';
import {
  CAMPUS_NAME_SHORT,
  canManageClass,
  castClassVote,
  classGroupMeta,
  classGroupName,
  classRelayRoster,
  confirmClassGroup,
  createClassRelay,
  createClassVote,
  isGuest,
  isRelayExpired,
  listClassFiles,
  listClassGroups,
  listClassHomework,
  listClassMembers,
  listClassMessages,
  listClassNotices,
  listClassVotes,
  listExternalResourceBriefs,
  publishClassNotice,
  scheduleClassHomework,
  sendClassMessage,
  uploadClassFile,
} from '../services/dataService';
import type { ClassFile, ClassFileCategory, ClassNotice } from '../services/dataService';
import type { AttachmentItem } from '../shared/types';

type GroupTab = 'notice' | 'chat' | 'members';
type CollabKey = 'files' | 'relay' | 'vote' | 'homework';

const TAG_META: Record<ClassNotice['tag'], { color: string; bg: string }> = {
  课程通知: { color: '#004B97', bg: '#EAF3FB' },
  班务通知: { color: '#92600A', bg: '#FFF7E6' },
  作业提醒: { color: '#BE123C', bg: '#FFF1F2' },
};

const ROLE_TONE: Record<string, string> = {
  班导师: '#004B97',
  辅导员: '#92600A',
  学委: '#0E6B4F',
  班长: '#5B21B6',
  团支书: '#9D174D',
  同学: '#51677D',
};

const FILE_CATEGORIES: ClassFileCategory[] = ['课程课件', '班务表格', '作业模板', '复习资料'];

const EXT_TONE: Record<string, string> = {
  pdf: '#BE123C',
  docx: '#1D4ED8',
  xlsx: '#0E6B4F',
  pptx: '#B45309',
};

const MAX_CLASS_FILES = 12;

function formatSize(size?: number): string {
  if (!size || size <= 0) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function ClassGroup() {
  const navigate = useNavigate();
  const { role, rev, bump, toast, user } = useApp();
  /* 班级群固定绑定本人所属班级校区，绝不随顶栏临时浏览校区串班 */
  const myClassCampus = user.homeCampusId;
  const allowed = (role === 'student' || role === 'teacher') && !isGuest();
  const isTeacher = role === 'teacher';
  const canInitiate = allowed && canManageClass(user);

  const [tab, setTab] = useState<GroupTab>('notice');
  const [drawer, setDrawer] = useState<CollabKey | null>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [form, setForm] = useState({ title: '', content: '', tag: '课程通知' as ClassNotice['tag'], needReply: false });
  const [draft, setDraft] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [fileCategory, setFileCategory] = useState<ClassFileCategory>('课程课件');
  const [classAttachments, setClassAttachments] = useState<AttachmentItem[]>([]);
  const [relayOpen, setRelayOpen] = useState(false);
  const [relayForm, setRelayForm] = useState({ title: '', deadline: '本周日 22:00' });
  const [voteOpen, setVoteOpen] = useState(false);
  const [voteForm, setVoteForm] = useState({ title: '', options: ['', '', ''] });

  const notices = useMemo(() => listClassNotices(myClassCampus), [myClassCampus, rev]);
  const groups = useMemo(() => listClassGroups(myClassCampus), [myClassCampus, rev]);
  const votes = useMemo(() => listClassVotes(myClassCampus), [myClassCampus, rev]);
  const homework = useMemo(() => listClassHomework(), [rev]);
  const files = useMemo(() => listClassFiles(myClassCampus), [myClassCampus, rev]);
  const external = useMemo(() => listExternalResourceBriefs(), [rev]);
  const messages = useMemo(() => listClassMessages(myClassCampus), [myClassCampus, rev]);
  const members = useMemo(() => listClassMembers(user), [user, rev]);
  const className = classGroupName(myClassCampus);
  const classMeta = classGroupMeta(myClassCampus);
  const online = 24 + (notices.length % 5);
  const canManage = canInitiate;
  const relayPending = groups.filter(
    (g) => g.confirmed < g.need && !(g.confirmedBy ?? []).includes(user.id),
  ).length;
  const votePending = votes.filter((v) => !v.mine).length;
  const homeworkPending = homework.filter((h) => !h.scheduled).length;

  const collab: { key: CollabKey; emoji: string; label: string; badge: string; hint: string }[] = [
    { key: 'files', emoji: '📁', label: '群文件', badge: String(files.length), hint: `本班 ${files.length} 份` },
    {
      key: 'relay',
      emoji: '📋',
      label: '群接龙',
      badge: String(relayPending > 0 ? relayPending : groups.length),
      hint: relayPending > 0 ? `待确认 ${relayPending}` : `已确认 ${groups.length}`,
    },
    {
      key: 'vote',
      emoji: '📊',
      label: '群投票',
      badge: String(votes.length),
      hint: votePending > 0 ? `待投 ${votePending}` : '已全部投完',
    },
    {
      key: 'homework',
      emoji: '📅',
      label: '群作业',
      badge: String(homeworkPending > 0 ? homeworkPending : homework.length),
      hint: homeworkPending > 0 ? `待安排 ${homeworkPending}` : '全部已加入',
    },
  ];

  const onConfirm = (recordId: string) => {
    const res = confirmClassGroup(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onPublish = () => {
    const res = publishClassNotice({ campusId: myClassCampus, ...form });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setForm({ title: '', content: '', tag: '课程通知', needReply: false });
      setPublishOpen(false);
      bump();
    }
  };

  const onSend = () => {
    if (isGuest()) {
      toast('登录后才能发言，请先到「我的」完成认证', 'error');
      return;
    }
    const res = sendClassMessage(myClassCampus, draft);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setDraft('');
      bump();
    }
  };

  const onUpload = () => {
    if (!classAttachments.length) {
      toast('先选择要上传的文件', 'info');
      return;
    }
    let okCount = 0;
    classAttachments.forEach((item) => {
      const res = uploadClassFile({
        campusId: myClassCampus,
        title: item.name.replace(/\.[^.]+$/, ''),
        category: fileCategory,
        ext: item.ext,
      });
      if (res.ok) {
        okCount += 1;
        const blobUrl = getAttachmentPreviewUrl(item.id);
        if (res.recordId && blobUrl) registerResourceBlob(res.recordId, blobUrl);
      }
    });
    toast(
      okCount ? `已上传 ${okCount} 份文件到本班群文件（仅本班可见）` : '文件上传失败，请重试',
      okCount ? 'success' : 'error',
    );
    if (okCount) {
      setClassAttachments([]);
      setUploadOpen(false);
      bump();
    }
  };

  const onDownloadFile = (f: ClassFile) => {
    const ok = triggerResourceDownload({
      title: f.title,
      ext: f.ext,
      course: className,
      uploader: f.uploader,
      recordId: f.id,
    });
    toast(ok ? `《${f.title}》已开始下载 · 本班免积分` : '当前浏览器不支持下载', ok ? 'success' : 'error');
  };

  const onCreateRelay = () => {
    const res = createClassRelay({ campusId: myClassCampus, title: relayForm.title, deadline: relayForm.deadline });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setRelayForm({ title: '', deadline: '本周日 22:00' });
      setRelayOpen(false);
      bump();
    }
  };

  const onCreateVote = () => {
    const res = createClassVote({ campusId: myClassCampus, title: voteForm.title, options: voteForm.options });
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) {
      setVoteForm({ title: '', options: ['', '', ''] });
      setVoteOpen(false);
      bump();
    }
  };

  const onVote = (voteId: string, optionId: string) => {
    const res = castClassVote(optionId, voteId, myClassCampus);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const jumpResources = () => {
    setDrawer(null);
    navigate('/academics?tab=resources');
  };

  if (!allowed) {
    return (
      <div className="pb-6">
        <BackHeader
          title="我的班级群"
          subtitle="本班师生专属空间"
          onBack={() => navigate(-1)}
          right={<Tag color="#51677D" bg="#F1F5F9">受限</Tag>}
        />
        <div className="px-3 pt-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-bold text-ink-900">
              <Lock size={16} className="text-[#51677D]" />
              班级群仅对本班师生开放
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-ink-500">
              {isGuest()
                ? '当前为游客浏览态，无法查看群成员、群文件，也不能参与群聊与投票。请先到「我的」完成学生或教师身份认证。'
                : '当前为后勤服务身份，班级群涉及同学隐私与班级内部事务，仅本班学生与班导师可访问。可前往「工作台」处理报修、入校审批等后勤事务。'}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => navigate('/profile')}
                className="rounded-xl bg-hohai-700 py-2 text-[10.5px] font-semibold text-white active:scale-[0.99]"
              >
                前往「我的」认证
              </button>
              <button
                onClick={() => navigate('/staff')}
                className="rounded-xl bg-hohai-50 py-2 text-[10.5px] font-semibold text-hohai-700 active:scale-[0.99]"
              >
                前往后勤工作台
              </button>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-6">
      <BackHeader
        title="我的班级群"
        subtitle={`${className} · 36 人 · ${online} 人在线`}
        onBack={() => navigate(-1)}
        right={<Tag color="#0E6B4F" bg="#ECFDF5" dot="#10B981">在线</Tag>}
      />

      <div className="px-3 pt-2">
        <Segmented<GroupTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'notice', label: '班级通知' },
            { value: 'chat', label: '群聊互动' },
            { value: 'members', label: '班级信息' },
          ]}
        />

        {/* 群协作百宝箱：仅在「群聊互动」展示 */}
        {tab === 'chat' && (
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {collab.map((c) => (
              <button
                key={c.key}
                onClick={() => setDrawer(c.key)}
                className="relative flex flex-col items-center gap-0.5 rounded-xl border border-hohai-100 bg-white px-1 pb-1.5 pt-2 shadow-soft active:scale-95"
              >
                <span className="absolute right-1 top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-hohai-700 px-1 text-[8px] font-bold leading-none text-white">
                  {c.badge}
                </span>
                <span className="text-[15px] leading-none">{c.emoji}</span>
                <span className="mt-0.5 text-[9.5px] font-bold leading-none text-ink-800">{c.label}</span>
                <span className="mt-0.5 w-full truncate text-center text-[7.5px] leading-none text-ink-400">{c.hint}</span>
              </button>
            ))}
          </div>
        )}

        {tab === 'notice' && (
          <div className="mt-2.5 space-y-2">
            {canInitiate && (
              <Card className="p-3">
                <button onClick={() => setPublishOpen((v) => !v)} className="flex w-full items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-800">
                    <Send size={13} className="text-hohai-600" />
                    发布班级通知
                  </span>
                  <ChevronDown size={14} className={cn('text-ink-300 transition', publishOpen && 'rotate-180')} />
                </button>
                {publishOpen && (
                  <div className="mt-2 space-y-2">
                    <input
                      value={form.title}
                      onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                      placeholder="通知标题"
                      className={cn(inputClass, 'h-8 px-2 text-[10px]')}
                    />
                    <textarea
                      value={form.content}
                      onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
                      placeholder="通知内容（选填）"
                      rows={2}
                      className={cn(inputClass, 'px-2 py-1.5 text-[10px]')}
                    />
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(Object.keys(TAG_META) as ClassNotice['tag'][]).map((tag) => (
                        <button
                          key={tag}
                          onClick={() => setForm((f) => ({ ...f, tag }))}
                          className={cn(
                            'rounded-full px-2 py-1 text-[9px] font-semibold',
                            form.tag === tag ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                          )}
                        >
                          {tag}
                        </button>
                      ))}
                      <label className="ml-auto flex items-center gap-1 text-[9px] text-ink-500">
                        <input
                          type="checkbox"
                          checked={form.needReply}
                          onChange={(e) => setForm((f) => ({ ...f, needReply: e.target.checked }))}
                        />
                        需要收到回复
                      </label>
                    </div>
                    <button
                      onClick={onPublish}
                      className="w-full rounded-lg hohai-gradient py-2 text-[11px] font-semibold text-white active:scale-[0.99]"
                    >
                      发布并推送本班同学
                    </button>
                  </div>
                )}
              </Card>
            )}

            {notices.map((n) => {
              const meta = TAG_META[n.tag];
              return (
                <Card key={n.id} className="p-3">
                  <div className="flex items-center gap-1.5">
                    <Tag color={meta.color} bg={meta.bg}>{n.tag}</Tag>
                    <span className="text-[9px] font-semibold" style={{ color: ROLE_TONE[n.roleLabel] ?? '#51677D' }}>
                      {n.author} · {n.roleLabel}
                    </span>
                    <span className="ml-auto text-[8.5px] text-ink-300">{formatRelative(n.createdAt)}</span>
                  </div>
                  <div className="mt-1.5 text-[12px] font-bold leading-snug text-ink-900">{n.title}</div>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-500">{n.content}</p>
                  {n.needReply && (
                    <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#FFF7E6] px-2 py-[2px] text-[8.5px] font-semibold text-[#B45309]">
                      📋 已联动接龙 · 请到「群接龙」收到确认
                    </div>
                  )}
                </Card>
              );
            })}

            <p className="px-1 text-[9px] leading-relaxed text-ink-300">
              群文件、接龙、投票与作业已收纳到「群聊互动」顶部协作栏，班级通知只保留班导师与班委发布的正式通知。
            </p>
          </div>
        )}

        {tab === 'chat' && (
          <div className="mt-2.5">
            <Card className="p-3">
              <div className="space-y-2.5">
                {messages.map((m) => (
                  <div key={m.id} className="flex items-start gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-hohai-50 text-[10px] font-bold text-hohai-700">
                      {m.author.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-ink-700">{m.author}</span>
                        <span
                          className="rounded-full px-1.5 py-[1px] text-[8px] font-medium"
                          style={{ color: ROLE_TONE[m.roleLabel] ?? '#51677D', background: '#F1F5F9' }}
                        >
                          {m.roleLabel}
                        </span>
                        <span className="ml-auto text-[8px] text-ink-300">{formatRelative(m.createdAt)}</span>
                      </div>
                      <p className="mt-0.5 rounded-lg bg-hohai-50/70 px-2 py-1.5 text-[10px] leading-relaxed text-ink-600">
                        {m.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex items-center gap-1.5">
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') onSend();
                  }}
                  placeholder="在班级群说点什么…"
                  className={cn(inputClass, 'h-8 flex-1 px-2 text-[10px]')}
                />
                <button
                  onClick={onSend}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-hohai-700 text-white active:scale-95"
                  aria-label="发送群消息"
                >
                  <Send size={13} />
                </button>
              </div>
            </Card>
          </div>
        )}

        {tab === 'members' && (
          <div className="mt-2.5 space-y-2">
            <Card className="overflow-hidden">
              <div className="hohai-gradient px-3 py-2.5 text-white">
                <div className="text-[8.5px] text-white/70">班级基本信息</div>
                <div className="mt-0.5 text-[14px] font-black leading-tight">{classMeta.name}</div>
                <div className="mt-0.5 text-[9px] text-white/80">
                  {classMeta.college} · {classMeta.campus}
                </div>
              </div>
              <div className="flex items-center gap-2 px-3 py-2 text-[9.5px] text-ink-500">
                <span className="flex items-center gap-1">
                  <Users size={11} className="text-hohai-600" />
                  班级人数 <b className="text-ink-800">{classMeta.size} 人</b>
                </span>
                <span className="ml-auto truncate text-ink-400">班训：{classMeta.motto}</span>
              </div>
            </Card>

            <Card className="p-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-800">
                <GraduationCap size={13} className="text-hohai-600" />
                老师与辅导员
                <span className="ml-auto text-[9px] font-normal text-ink-400">{members.teachers.length} 位</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {members.teachers.map((m) => (
                  <div key={m.name} className="flex items-center gap-2 rounded-xl bg-hohai-50/70 px-2.5 py-2">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-hohai-700">
                      {m.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-ink-800">{m.name}</span>
                        <span
                          className="rounded-full px-1.5 py-[1px] text-[8px] font-medium"
                          style={{ color: ROLE_TONE[m.roleLabel] ?? '#51677D', background: '#FFFFFF' }}
                        >
                          {m.roleLabel}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[8.5px] text-ink-400">{m.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-3">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-ink-800">
                <Users size={13} className="text-hohai-600" />
                本班同学
                <span className="ml-auto text-[9px] font-normal text-ink-400">{members.classmates.length} 位</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {members.classmates.map((m) => (
                  <div key={`${m.name}-${m.roleLabel}`} className="rounded-xl bg-hohai-50/70 px-2 py-1.5">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-[10.5px] font-semibold text-ink-800">{m.name}</span>
                      <span
                        className="shrink-0 rounded-full px-1 py-[1px] text-[8px] font-medium"
                        style={{ color: ROLE_TONE[m.roleLabel] ?? '#51677D', background: '#FFFFFF' }}
                      >
                        {m.roleLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[8.5px] text-ink-400">{m.detail}</div>
                  </div>
                ))}
              </div>
            </Card>
            <p className="px-1 text-[9px] leading-relaxed text-ink-300">
              {CAMPUS_NAME_SHORT(myClassCampus)} · {className}，名单仅本班可见。
            </p>
          </div>
        )}
      </div>

      {/* 📁 群文件抽屉：班级内文件与班级外公开资料严格分区 */}
      <Sheet
        open={drawer === 'files'}
        onClose={() => setDrawer(null)}
        title="群文件 · 本班专属空间"
        footer={
          <button
            onClick={jumpResources}
            className="flex w-full items-center justify-center gap-1 rounded-xl bg-hohai-50 py-2 text-[10px] font-semibold text-hohai-700 active:scale-[0.99]"
          >
            前往全校资料共享库
            <ChevronRight size={12} />
          </button>
        }
      >
        <div className="space-y-2">
          <div className="rounded-xl bg-[#ECFDF5] px-2.5 py-2">
            <div className="text-[10px] font-bold text-[#0E6B4F]">🔒 班级内文件（仅本班师生可见 · 免积分）</div>
            <div className="mt-0.5 text-[8.5px] leading-relaxed text-[#0E6B4F]/75">
              与全校公开资料库物理隔离：本班上传的文件不会出现在班级外，班级外资料也不会混入这里。
            </div>
          </div>

          {canManage && (
            <Card className="p-2.5">
              <button onClick={() => setUploadOpen((v) => !v)} className="flex w-full items-center justify-between">
                <span className="text-[10.5px] font-bold text-ink-800">+ 上传本班文件（支持多选，最多 12 份）</span>
                <ChevronDown size={13} className={cn('text-ink-300 transition', uploadOpen && 'rotate-180')} />
              </button>
              {uploadOpen && (
                <div className="mt-2 space-y-1.5">
                  <div className="flex flex-wrap gap-1">
                    {FILE_CATEGORIES.map((c) => (
                      <button
                        key={c}
                        onClick={() => setFileCategory(c)}
                        className={cn(
                          'rounded-full px-2 py-1 text-[8.5px] font-semibold',
                          fileCategory === c ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                        )}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <AttachmentUploader
                    value={classAttachments}
                    onChange={setClassAttachments}
                    max={MAX_CLASS_FILES}
                  />
                  <button
                    onClick={onUpload}
                    disabled={!classAttachments.length}
                    className="w-full rounded-lg bg-hohai-700 py-1.5 text-[9.5px] font-semibold text-white active:scale-[0.99] disabled:opacity-40"
                  >
                    {classAttachments.length ? `确认上传 ${classAttachments.length} 份文件` : '请先选择附件'}
                  </button>
                </div>
              )}
            </Card>
          )}

          {files.map((f) => (
            <div key={f.id} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
              <div className="flex items-start gap-2">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[8px] font-bold uppercase text-white"
                  style={{ background: EXT_TONE[f.ext] ?? '#51677D' }}
                >
                  {f.ext}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10.5px] font-semibold text-ink-800">{f.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8.5px] text-ink-400">
                    <span className="rounded-full bg-white px-1.5 py-[1px] font-semibold text-hohai-700">{f.category}</span>
                    <span className="font-semibold" style={{ color: ROLE_TONE[f.roleLabel] ?? '#51677D' }}>
                      {f.uploader} · {f.roleLabel}
                    </span>
                    {f.size ? <span>{formatSize(f.size)}</span> : null}
                    <span>{formatRelative(f.createdAt)}</span>
                  </div>
                </div>
                <button
                  onClick={() => onDownloadFile(f)}
                  className="shrink-0 rounded-md bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95"
                >
                  下载
                </button>
              </div>
            </div>
          ))}

          <div className="rounded-xl border border-dashed border-[#C4B5FD] bg-[#F5F3FF] px-2.5 py-2">
            <div className="text-[10px] font-bold text-[#5B21B6]">🌐 班级外公开资料（全校跨班共享 · 积分互助）</div>
            <div className="mt-0.5 text-[8.5px] leading-relaxed text-[#5B21B6]/75">
              以下为外部公共库摘要，与上方本班文件严格隔开 · 下载需 10 浪花
            </div>
            <div className="mt-1.5 space-y-1">
              {external.map((r) => (
                <div key={r.id} className="flex items-center gap-1.5 rounded-lg bg-white/85 px-2 py-1">
                  <span className="min-w-0 flex-1 truncate text-[9.5px] text-ink-600">{r.title}</span>
                  <span className="shrink-0 text-[8px] text-ink-300">{r.course}</span>
                  <span className="shrink-0 rounded-full bg-[#F5F3FF] px-1.5 py-[1px] text-[8px] font-semibold text-[#5B21B6]">
                    10 浪花
                  </span>
                </div>
              ))}
            </div>
            <button
              onClick={jumpResources}
              className="mt-1.5 flex w-full items-center justify-center gap-0.5 rounded-lg bg-white py-1.5 text-[9px] font-semibold text-[#5B21B6] active:scale-[0.99]"
            >
              前往全校资料共享库
              <ChevronRight size={10} />
            </button>
          </div>
        </div>
      </Sheet>

      {/* 📋 群接龙抽屉 */}
      <Sheet open={drawer === 'relay'} onClose={() => setDrawer(null)} title={`群接龙 · ${groups.length} 条`}>
        <div className="space-y-2">
          {canManage && (
            <Card className="p-2.5">
              <button onClick={() => setRelayOpen((v) => !v)} className="flex w-full items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink-800">
                  <Users size={12} className="text-hohai-600" />
                  发起新接龙
                </span>
                <ChevronDown size={13} className={cn('text-ink-300 transition', relayOpen && 'rotate-180')} />
              </button>
              {relayOpen && (
                <div className="mt-2 space-y-1.5">
                  <input
                    value={relayForm.title}
                    onChange={(e) => setRelayForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="接龙标题，例如「本周六志愿清扫报名」"
                    className={cn(inputClass, 'h-8 px-2 text-[10px]')}
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      value={relayForm.deadline}
                      onChange={(e) => setRelayForm((f) => ({ ...f, deadline: e.target.value }))}
                      placeholder="截止时间"
                      className={cn(inputClass, 'h-8 flex-1 px-2 text-[10px]')}
                    />
                    <button
                      onClick={onCreateRelay}
                      className="shrink-0 rounded-lg bg-hohai-700 px-2.5 py-1.5 text-[9.5px] font-semibold text-white active:scale-95"
                    >
                      发起并同步群聊
                    </button>
                  </div>
                  <p className="text-[8px] text-ink-300">
                    以「{user.name} · {isTeacher ? '班导师' : user.classDuty ?? '班委'}」名义发起，普通同学不冒充班委。
                  </p>
                </div>
              )}
            </Card>
          )}

          {groups.length === 0 && <p className="text-[9.5px] text-ink-300">暂无进行中的接龙</p>}
          {groups.map((g) => {
            const roster = classRelayRoster(g, user.id);
            const open = openGroup === g.recordId;
            const mineConfirmed = (g.confirmedBy ?? []).includes(user.id);
            const expired = isRelayExpired(g.deadline);
            const full = g.confirmed >= g.need;
            return (
              <div key={g.recordId} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10.5px] font-semibold text-ink-800">{g.title}</div>
                    <div className="mt-0.5 truncate text-[8.5px] text-ink-400">
                      {g.groupName} · 截止 {g.deadline}
                    </div>
                  </div>
                  <button
                    onClick={() => onConfirm(g.recordId)}
                    disabled={expired || full || mineConfirmed}
                    className={cn(
                      'shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold active:scale-95',
                      expired || full || mineConfirmed
                        ? 'bg-white text-ink-400'
                        : 'bg-hohai-700 text-white',
                    )}
                  >
                    {expired ? '已截止' : mineConfirmed ? '已确认 ✓' : full ? '已满员' : '收到确认'}
                  </button>
                </div>
                <button onClick={() => setOpenGroup(open ? null : g.recordId)} className="mt-1.5 flex w-full items-center gap-2">
                  <ProgressBar value={(g.confirmed / g.need) * 100} height={4} className="flex-1" />
                  <span className="tnum shrink-0 text-[9px] font-semibold text-hohai-700">
                    {g.confirmed}/{g.need}
                  </span>
                  <ChevronDown size={11} className={cn('shrink-0 text-ink-300 transition', open && 'rotate-180')} />
                </button>
                {open && (
                  <div className="mt-1.5 space-y-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[8.5px] text-ink-400">已确认 {g.confirmed} 人：</span>
                      {roster.confirmedNames.map((name) => (
                        <span key={`c-${name}`} className="rounded-full bg-white px-1.5 py-[1px] text-[8.5px] font-medium text-[#0E6B4F] shadow-sm">
                          {name}
                        </span>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="text-[8.5px] text-ink-400">未确认：</span>
                      {roster.unconfirmedNames.map((name) => (
                        <span key={`u-${name}`} className="rounded-full bg-white px-1.5 py-[1px] text-[8.5px] text-ink-500 shadow-sm">
                          {name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* 📊 群投票抽屉 */}
      <Sheet open={drawer === 'vote'} onClose={() => setDrawer(null)} title={`群投票 · ${votes.length} 项`}>
        <div className="space-y-2">
          {canManage && (
            <Card className="p-2.5">
              <button onClick={() => setVoteOpen((v) => !v)} className="flex w-full items-center justify-between">
                <span className="flex items-center gap-1.5 text-[10.5px] font-bold text-ink-800">
                  <Vote size={12} className="text-hohai-600" />
                  发起新班级投票
                </span>
                <ChevronDown size={13} className={cn('text-ink-300 transition', voteOpen && 'rotate-180')} />
              </button>
              {voteOpen && (
                <div className="mt-2 space-y-1.5">
                  <input
                    value={voteForm.title}
                    onChange={(e) => setVoteForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="投票标题，例如「春游目的地选择」"
                    className={cn(inputClass, 'h-8 px-2 text-[10px]')}
                  />
                  {voteForm.options.map((opt, i) => (
                    <input
                      key={i}
                      value={opt}
                      onChange={(e) =>
                        setVoteForm((f) => ({ ...f, options: f.options.map((o, idx) => (idx === i ? e.target.value : o)) }))
                      }
                      placeholder={`选项 ${i + 1}${i > 1 ? '（选填）' : ''}`}
                      className={cn(inputClass, 'h-8 px-2 text-[10px]')}
                    />
                  ))}
                  <button
                    onClick={onCreateVote}
                    className="w-full rounded-lg bg-hohai-700 py-1.5 text-[9.5px] font-semibold text-white active:scale-[0.99]"
                  >
                    发布投票并同步群聊
                  </button>
                  <p className="text-[8px] text-ink-300">新建投票从 0 票起算，署名「{user.name} · 同学」。</p>
                </div>
              )}
            </Card>
          )}

          {votes.map((v) => {
            const total = v.options.reduce((sum, o) => sum + o.count, 0);
            return (
              <div key={v.id} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate text-[10.5px] font-bold text-ink-800">{v.title}</span>
                  <span className="shrink-0 text-[8.5px] text-ink-300">{v.mine ? '已投' : '点击选项即投'}</span>
                </div>
                <div className="mt-1.5 space-y-1">
                  {v.options.map((o) => {
                    const pct = total ? Math.round((o.count / total) * 100) : 0;
                    const active = v.mine === o.id;
                    return (
                      <button
                        key={o.id}
                        disabled={!!v.mine}
                        onClick={() => onVote(v.id, o.id)}
                        className="relative w-full overflow-hidden rounded-lg bg-white px-2 py-1.5 text-left active:scale-[0.99] disabled:active:scale-100"
                      >
                        <span
                          className="absolute inset-y-0 left-0 rounded-lg"
                          style={{ width: `${pct}%`, background: active ? '#BFDBFE' : '#EAF3FB' }}
                        />
                        <span className="relative flex items-center gap-1.5">
                          <span
                            className={cn(
                              'min-w-0 flex-1 truncate text-[9.5px]',
                              active ? 'font-bold text-hohai-700' : 'text-ink-600',
                            )}
                          >
                            {o.label}
                          </span>
                          {active && <Check size={10} className="shrink-0 text-hohai-700" />}
                          <span className="tnum shrink-0 text-[9px] font-semibold text-ink-500">{o.count}</span>
                          <span className="tnum shrink-0 text-[8px] text-ink-300">{pct}%</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </Sheet>

      {/* 📅 群作业抽屉 */}
      <Sheet
        open={drawer === 'homework'}
        onClose={() => setDrawer(null)}
        title={`群作业 · ${homeworkPending} 项待安排`}
      >
        <div className="space-y-2">
          {homework.map((h) => (
            <div key={h.id} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[10.5px] font-semibold text-ink-800">{h.title}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[8.5px] text-ink-400">
                    <span className="rounded-full bg-white px-1.5 py-[1px] font-semibold text-hohai-700">{h.course}</span>
                    <span>截止 {h.deadline}</span>
                  </div>
                </div>
                <button
                  disabled={h.scheduled}
                  onClick={() => {
                    const res = scheduleClassHomework(h);
                    toast(res.message, res.ok ? 'success' : 'error');
                    if (res.ok) bump();
                  }}
                  className={cn(
                    'shrink-0 rounded-md px-2 py-1 text-[9px] font-semibold active:scale-95',
                    h.scheduled
                      ? 'bg-white text-[#0E6B4F]'
                      : 'bg-[#FFF7E6] text-[#92600A]',
                  )}
                >
                  {h.scheduled ? '已加入课表 ✓' : (
                    <span className="flex items-center gap-0.5">
                      <CalendarPlus size={9} />
                      转入课表
                    </span>
                  )}
                </button>
              </div>
            </div>
          ))}
          <p className="px-1 text-[8.5px] leading-relaxed text-ink-300">
            三项作业按不同截止日错峰排入不同星期节次（本周五 9-10 节 / 下周二 7-8 节 / 下周日 11-12 节），
            仅写入本人课表，不影响其他同学。
          </p>
        </div>
      </Sheet>
    </div>
  );
}
