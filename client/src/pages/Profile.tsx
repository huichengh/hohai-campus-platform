import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  Building2,
  ChefHat,
  ChevronDown,
  ChevronRight,
  KeyRound,
  LogOut,
  QrCode,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  Users,
  Waves,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  BackHeader,
  Card,
  Modal,
  PrimaryButton,
  ProgressBar,
  SectionHeader,
  Tag,
  inputClass,
} from '../components/ui';
import { HohaiPattern } from '../components/HohaiPattern';
import { Live2DHaiBao } from '../components/Live2DHaiBao';
import { useApp } from '../store/AppProvider';
import { DORM_NOTICE_META, HAIBAO_SKINS, LOGIN_ROLES, ROLE_META } from '../shared/constants';
import { CAMPUS_NAME, CAMPUS_SHORT, cn, formatRelative } from '../shared/utils';
import {
  classGroupName,
  getDorm,
  listAchievements,
  listClassGroups,
  listClassNotices,
  listDormNotices,
  listRedemptions,
  listSkins,
  listSubscriptions,
  resetAllData,
  setHaiBaoSkin,
  staffStats,
  teacherStats,
} from '../services/dataService';
import { AI_GATEWAY, aiCloudReady, askAI, getTempKey, setTempKey } from '../services/aiClient';
import { APP_BUILD, APP_NAME, APP_VERSION, VERSION_HISTORY, pickRandomHohaiQuote } from '../shared/version';
import type { RoleId } from '../shared/types';

/** 统一认证账号前缀决定身份：STAFF-* 后勤、T-* 教师、其余学生 */
function roleOfAccount(account: string): RoleId {
  const value = account.trim().toUpperCase();
  if (value.startsWith('STAFF-')) return 'staff';
  if (value.startsWith('T-')) return 'teacher';
  return 'student';
}

export function Profile() {
  const navigate = useNavigate();
  const { user, role, campusId, level, points, growthPoints, rev, bump, switchRole, toast, setPasscodeOpen } = useApp();
  const [authOpen, setAuthOpen] = useState(false);
  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [keyDraft, setKeyDraft] = useState(getTempKey());
  const [keySaved, setKeySaved] = useState(Boolean(getTempKey()));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');
  const [quote, setQuote] = useState(() => pickRandomHohaiQuote());

  const redemptions = useMemo(() => listRedemptions(), [rev]);
  const subscriptions = useMemo(() => listSubscriptions(), [rev]);
  const achievements = useMemo(() => listAchievements(), [rev]);
  const skins = useMemo(() => listSkins(), [rev]);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const dorm = useMemo(() => getDorm(), [rev]);
  const classInfo = useMemo(() => {
    const home = user.homeCampusId;
    const notices = listClassNotices(home);
    const pending = listClassGroups(home).filter(
      (g) => g.confirmed < g.need && !(g.confirmedBy ?? []).includes(user.id),
    ).length;
    return { name: classGroupName(home), latest: notices[0]?.title ?? '暂无班级通知', pending };
  }, [user.homeCampusId, user.id, rev]);
  const staff = useMemo(() => staffStats(campusId), [rev, campusId]);
  const teacher = useMemo(() => teacherStats(), [rev]);
  const dormNotice = useMemo(
    () => listDormNotices(dorm.campusId, dorm.building)[0],
    [rev, dorm.campusId, dorm.building],
  );

  const needAuth = role === 'guest' || authOpen;
  const staffLike = role === 'staff' || role === 'teacher';
  const aiOnline = keySaved || aiCloudReady();
  const aiMode = keySaved
    ? '会话 Key 直连'
    : aiCloudReady()
      ? AI_GATEWAY
        ? '云端 AI 网关在线'
        : '同源后端在线'
      : '本地实时引擎';

  const login = () => {
    if (!studentNo.trim() || !password.trim()) {
      toast('请输入学号与统一认证密码', 'error');
      return;
    }
    const accountRole = roleOfAccount(studentNo);
    switchRole(accountRole);
    setAuthOpen(false);
    toast(`${studentNo.trim()} 统一认证成功，${ROLE_META[accountRole].persona}欢迎回来`, 'success');
    setStudentNo('');
    setPassword('');
  };

  const quickLogin = (r: RoleId) => {
    switchRole(r);
    setAuthOpen(false);
    toast(`已以${ROLE_META[r].label} · ${ROLE_META[r].persona} 身份进入`, 'success');
  };

  const doReset = () => {
    resetAllData();
    setResetOpen(false);
    toast('已恢复初始演示数据，即将刷新', 'success');
    window.setTimeout(() => window.location.reload(), 500);
  };

  const saveKey = () => {
    setTempKey(keyDraft.trim());
    setKeySaved(Boolean(keyDraft.trim()));
    toast(keyDraft.trim() ? '智谱 Key 已保存到当前浏览器会话' : '已清除临时 Key，将使用本地引擎', 'success');
  };

  const testEngine = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const res = await askAI('用一句话介绍河海大学三校区的智慧校园服务');
      const label =
        res.source === 'cloud-direct'
          ? '会话 Key 直连'
          : res.source === 'cloud-server'
            ? AI_GATEWAY
              ? '云端 AI 网关在线'
              : '同源后端在线'
            : '本地实时引擎';
      setTestResult(`${label} · ${res.text.slice(0, 48)}…`);
    } catch {
      setTestResult('本地引擎可用，AI 会自动降级，无需担心');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="pb-6">
      <BackHeader title="我的" subtitle="身份 · 资产 · 福利 · AI 引擎" onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        {needAuth ? (
          <Card className="relative overflow-hidden p-3.5">
            <HohaiPattern opacity={0.07} />
            <div className="relative">
              <img
                src="./brand-emblem.jpg"
                alt="河海大学"
                className="mx-auto mb-2 h-14 w-14 rounded-full bg-white object-cover shadow-sm ring-2 ring-hohai-100"
              />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-900">
                  <ShieldCheck size={15} className="text-hohai-600" />
                  河海统一身份认证
                </div>
                <span className="rounded-full bg-hohai-50 px-2 py-[2px] text-[8.5px] text-hohai-600">内嵌登录</span>
              </div>
              <p className="mt-1 text-[9.5px] leading-relaxed text-ink-400">
                登录后可提交建言、兑换福利、核对成绩与使用后勤工作台。账号信息仅用于校内身份校验。
              </p>
              <div className="mt-2.5 space-y-2">
                <input
                  value={studentNo}
                  onChange={(e) => setStudentNo(e.target.value)}
                  className={inputClass}
                  placeholder={staffLike ? '工号 · 例如 STAFF-2048' : '学号 · 例如 2024010101'}
                  inputMode={staffLike ? 'text' : 'numeric'}
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClass}
                  placeholder="统一认证密码"
                />
              </div>
              <PrimaryButton className="mt-2.5 w-full" onClick={login} icon={<KeyRound size={14} />}>
                统一认证登录
              </PrimaryButton>
              <div className="mt-1.5 text-[8.5px] text-ink-300">演示学号 2024010101 · 也可使用下方官方身份一键直登</div>

              <div className="mt-3 flex items-center gap-2">
                <span className="h-px flex-1 bg-hohai-100" />
                <span className="text-[8.5px] text-ink-300">官方演示身份 · 单行一键直登</span>
                <span className="h-px flex-1 bg-hohai-100" />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {LOGIN_ROLES.map((r) => {
                  const meta = ROLE_META[r];
                  return (
                    <button
                      key={r}
                      onClick={() => quickLogin(r)}
                      className="flex flex-col items-center gap-1 rounded-xl border border-hohai-100 bg-white/90 px-1 py-2 shadow-soft active:scale-95"
                    >
                      <span className="text-[14px] leading-none">{meta.emoji}</span>
                      <span className="text-[9.5px] font-bold leading-none text-ink-800">{meta.label}</span>
                      <span className="w-full truncate text-center text-[7.5px] leading-none text-ink-400">
                        {meta.persona}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                onClick={() => {
                  switchRole('guest');
                  setAuthOpen(false);
                  toast('已进入游客浏览态，登录后可解锁全部功能', 'info');
                }}
                className="mt-2 w-full text-center text-[9px] text-ink-300 active:opacity-70"
              >
                游客先逛逛 →
              </button>
            </div>
          </Card>
        ) : (
          <Card
            className="relative overflow-hidden rounded-2xl border-0 p-3.5 text-white shadow-md"
            style={{ background: 'linear-gradient(135deg, #004B97 0%, #00A6D6 100%)' }}
          >
            <img
              src="./brand-watermark-white.png"
              alt=""
              className="pointer-events-none absolute -bottom-8 -right-10 z-0 w-48 select-none opacity-15"
            />
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[9.5px] text-white/70">
                    <ShieldCheck size={11} />
                    河海大学统一认证 · 已登录
                  </div>
                  <div className="mt-1 truncate text-[19px] font-black leading-tight">{user.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="rounded-full bg-white/20 px-2 py-[2px] text-[9px] font-semibold">
                      {ROLE_META[user.role].emoji} {ROLE_META[user.role].label}
                    </span>
                    <span className="text-[9.5px] text-white/80">{user.college}</span>
                  </div>
                  <div className="mt-1 text-[9px] text-white/65">
                    {staffLike ? '工号' : '学号'} {user.studentNo} · {CAMPUS_NAME[user.homeCampusId]}
                  </div>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-[17px] font-black">
                  {ROLE_META[user.role].avatar}
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-white/12 px-2.5 py-2">
                <div className="flex items-center justify-between text-[9.5px]">
                  <span className="font-semibold text-white/90">水之子成长 · {level.current.name}</span>
                  <span className="tnum text-white/70">
                    {level.next ? `距「${level.next.name}」还差 ${Math.max(0, level.next.min - growthPoints)} 成长值` : '已达最高段位'}
                  </span>
                </div>
                <ProgressBar value={level.progress} color="#FFFFFF" height={5} className="mt-1.5" />
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[9px] text-white/70">
                    <Waves size={10} /> 可用浪花积分
                  </span>
                  <span className="tnum text-[16px] font-black leading-none">{points}</span>
                </div>
                <div className="mt-1 text-[8.5px] text-white/60">成长值 {growthPoints} · 兑换福利只扣浪花，不扣成长值</div>
              </div>

              <div className="mt-2.5 flex gap-2">
                <button
                  onClick={() => setAuthOpen(true)}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/18 py-1.5 text-[10px] font-semibold text-white active:scale-[0.98]"
                >
                  <UserCheck size={12} />
                  切换账号
                </button>
                <button
                  onClick={() => {
                    switchRole('guest');
                    toast('已退出统一认证，进入游客浏览态', 'info');
                  }}
                  className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-white/12 py-1.5 text-[10px] font-semibold text-white/85 active:scale-[0.98]"
                >
                  <LogOut size={12} />
                  退出登录
                </button>
              </div>
            </div>
          </Card>
        )}

        {/* 三端自适应中间卡 */}
        {role === 'student' && (
          <Card className="mt-2 p-3">
            <div className="flex items-start justify-between gap-2" onClick={() => navigate('/dorm-life')}>
              <div className="min-w-0">
                <div className="text-[9px] text-ink-400">我的宿舍</div>
                <div className="mt-0.5 truncate text-[12.5px] font-bold text-ink-900">
                  {CAMPUS_SHORT[user.homeCampusId]} {user.dormBuilding} {dorm.room}
                </div>
              </div>
              <span className="shrink-0 rounded-lg bg-hohai-50 px-2 py-1 text-[9px] font-semibold text-hohai-700">
                剩余电量 {dorm.electricity.toFixed(1)}kWh
              </span>
            </div>
            {dormNotice ? (
              <button
                onClick={() => navigate('/dorm-life')}
                className="mt-2 flex w-full items-start gap-1.5 rounded-xl bg-[#FFFBF3] px-2 py-1.5 text-left active:scale-[0.99]"
              >
                <Tag
                  color={DORM_NOTICE_META[dormNotice.type].color}
                  bg={DORM_NOTICE_META[dormNotice.type].bg}
                  className="shrink-0"
                >
                  {DORM_NOTICE_META[dormNotice.type].label}
                </Tag>
                <span className="line-2 min-w-0 flex-1 text-[9.5px] leading-snug text-ink-600">{dormNotice.title}</span>
              </button>
            ) : (
              <p className="mt-2 text-[9px] text-ink-400">暂无本楼栋公告，后勤发布后会置顶提醒。</p>
            )}
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[
                { label: '洗衣下单', tab: 'utility' },
                { label: '云打印', tab: 'print' },
                { label: '教学楼咖啡', tab: 'coffee' },
              ].map((s) => (
                <button
                  key={s.tab}
                  onClick={() => navigate(`/dorm-life?tab=${s.tab}`)}
                  className="rounded-xl bg-hohai-50 px-1 py-2 text-[9.5px] font-semibold text-hohai-700 active:scale-95"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </Card>
        )}

        {role === 'student' && (
          <button
            onClick={() => navigate('/class-group')}
            className="mt-2 w-full rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
                <Users size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-bold text-ink-900">我的班级群</span>
                <span className="mt-0.5 block truncate text-[9px] text-ink-400">{classInfo.name} · 共 36 人</span>
              </span>
              {classInfo.pending > 0 ? (
                <span className="shrink-0 rounded-full bg-danger px-2 py-[2px] text-[9px] font-bold text-white">
                  {classInfo.pending} 条待确认
                </span>
              ) : (
                <ChevronRight size={14} className="shrink-0 text-ink-300" />
              )}
            </div>
            <div className="mt-2 truncate rounded-lg bg-hohai-50/70 px-2 py-1.5 text-[9.5px] text-ink-600">
              {classInfo.latest}
            </div>
          </button>
        )}

        {role === 'staff' && (
          <button
            onClick={() => navigate('/staff-workbench')}
            className="mt-2 w-full rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7EC] text-[#B45309]">
                <Building2 size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-bold text-ink-900">后勤服务工作台快捷入口</span>
                <span className="mt-0.5 block truncate text-[9px] text-ink-400">食堂推热 · 宿管公告 · 报修与设备</span>
              </span>
              <span className="shrink-0 rounded-lg bg-[#F59E0B] px-2 py-1 text-[9px] font-semibold text-white">进入</span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {[
                { k: '今日推热', v: String(staff.todayPushed) },
                { k: '待处理报修', v: String(staff.pendingRepairs) },
                { k: '在线设备', v: `${staff.onlineDevices}/${staff.totalDevices}` },
              ].map((s) => (
                <span key={s.k} className="rounded-xl bg-[#FFFBF3] px-1.5 py-1.5 text-center">
                  <span className="tnum block text-[14px] font-black leading-none text-[#B45309]">{s.v}</span>
                  <span className="mt-0.5 block text-[8px] leading-none text-ink-400">{s.k}</span>
                </span>
              ))}
            </div>
          </button>
        )}

        {role === 'teacher' && (
          <button
            onClick={() => navigate('/academics?tab=courses')}
            className="mt-2 w-full rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
                <Award size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-bold text-ink-900">教学反馈信箱快捷入口</span>
                <span className="mt-0.5 block truncate text-[9px] text-ink-400">认领课程 · 查收匿名建议 · 标记已阅采纳</span>
              </span>
              {teacher.pendingAdvice > 0 && (
                <span className="shrink-0 rounded-full bg-danger px-2 py-[2px] text-[9px] font-bold text-white">
                  {teacher.pendingAdvice}
                </span>
              )}
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {[
                { k: '未读私密建议', v: String(teacher.pendingAdvice) },
                { k: '累计建议', v: String(teacher.totalAdvice) },
                { k: '已认领课程', v: `${teacher.claimed}/${teacher.courses.length}` },
              ].map((s) => (
                <span key={s.k} className="rounded-xl bg-hohai-50 px-1.5 py-1.5 text-center">
                  <span className="tnum block text-[14px] font-black leading-none text-hohai-700">{s.v}</span>
                  <span className="mt-0.5 block text-[8px] leading-none text-ink-400">{s.k}</span>
                </span>
              ))}
            </div>
          </button>
        )}

        {(role === 'student' || role === 'teacher') && (
          <button
            onClick={() => navigate('/class-group')}
            className="mt-2 flex w-full items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
              <Users size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-bold text-ink-900">
                {role === 'teacher' ? '所带班级群 · 发布班级通知' : '我的班级群 · 通知 / 群聊 / 班级信息'}
              </span>
              <span className="mt-0.5 block truncate text-[9px] text-ink-400">
                {classInfo.name} · 通知 / 群聊 / 班级信息
              </span>
            </span>
            {classInfo.pending > 0 ? (
              <Tag color="#B45309" bg="#FFF7E6">{classInfo.pending} 条待确认</Tag>
            ) : (
              <ChevronRight size={14} className="shrink-0 text-ink-300" />
            )}
          </button>
        )}

        {role === 'guest' && (
          <div className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-[9px] text-ink-400">
            游客仅可浏览公开内容，完成统一认证后解锁宿舍、工作台、成绩与浪花积分。
          </div>
        )}

        {/* 4 格资产卡 */}
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[
            { label: '浪花积分', value: points, icon: <Waves size={14} />, tone: '#004B97', onClick: () => navigate('/welfare') },
            { label: '福利券包', value: redemptions.length, icon: <Ticket size={14} />, tone: '#C8A24A', onClick: () => navigate('/welfare') },
            { label: '本命菜订阅', value: subscriptions.length, icon: <ChefHat size={14} />, tone: '#F59E0B', onClick: () => navigate('/canteen/self-select') },
            {
              label: '成就解锁',
              value: unlockedCount,
              icon: <Award size={14} />,
              tone: '#0E9F6E',
              onClick: () => toast(`已解锁 ${unlockedCount}/${achievements.length} 项成就`, 'info'),
            },
          ].map((item) => (
            <button
              key={item.label}
              onClick={item.onClick}
              className="flex flex-col items-center gap-1 rounded-2xl bg-white px-1 py-2.5 shadow-soft active:scale-95"
            >
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg"
                style={{ background: `${item.tone}14`, color: item.tone }}
              >
                {item.icon}
              </span>
              <span className="tnum text-[15px] font-black leading-none text-ink-900">{item.value}</span>
              <span className="text-[8.5px] leading-none text-ink-400">{item.label}</span>
            </button>
          ))}
        </div>

        {/* 福利券包 */}
        <SectionHeader
          className="mt-4"
          title="福利券包"
          subtitle="兑换记录 · 核销码随时可查"
          action="查看全部"
          onAction={() => navigate('/welfare')}
          icon={<Ticket size={13} className="text-[#C8A24A]" />}
        />
        <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-0.5">
          {redemptions.length === 0 ? (
            <button
              onClick={() => navigate('/welfare')}
              className="flex w-full items-center gap-2 rounded-2xl border border-dashed border-hohai-200 bg-white/70 px-3 py-3 text-left"
            >
              <Ticket size={18} className="shrink-0 text-hohai-300" />
              <span className="min-w-0 flex-1">
                <span className="block text-[10.5px] font-semibold text-ink-700">券包还是空的</span>
                <span className="mt-0.5 block text-[9px] text-ink-400">用浪花积分兑换河海杂志社联名与校园实用福利</span>
              </span>
            </button>
          ) : (
            redemptions.slice(0, 8).map((r) => {
              const payload = r.payload as { title?: string; points?: number; status?: string; code?: string };
              return (
                <div key={r.id} className="w-[148px] shrink-0 rounded-2xl bg-gradient-to-br from-[#FFF9EC] to-white p-2.5 shadow-soft">
                  <div className="line-2 text-[10.5px] font-bold leading-snug text-ink-900">
                    {payload.title ?? '福利兑换'}
                  </div>
                  <div className="mt-1 text-[9px] text-ink-400">{payload.points ?? 0} 浪花兑换</div>
                  <div className="mt-1.5 rounded-md bg-white/85 px-1.5 py-1">
                    <div className="text-[7.5px] text-ink-300">核销码</div>
                    <div className="tnum text-[9.5px] font-bold tracking-wider text-[#92600A]">
                      {payload.code ?? 'SZZ-XXXXXX'}
                    </div>
                  </div>
                  <div className="mt-1 text-[8px] text-ink-400">{payload.status ?? '待核销'}</div>
                </div>
              );
            })
          )}
        </div>

        {/* 通行码与奥蓝状态 */}
        <SectionHeader
          className="mt-4"
          title="身份通行"
          subtitle="动态通行码 · 奥蓝门户状态"
          icon={<QrCode size={13} className="text-hohai-600" />}
        />
        <Card className="divide-y divide-hohai-50">
          <button
            onClick={() => setPasscodeOpen(true)}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-hohai-50/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
              <QrCode size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-ink-800">动态校园通行码</span>
              <span className="mt-0.5 block text-[8.5px] text-ink-400">随身份自适应 · 30 秒刷新 · 校训防伪条</span>
            </span>
            <span className="shrink-0 rounded-lg bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white">出示</span>
          </button>
          <button
            onClick={() => navigate('/aolan')}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-hohai-50/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#EAF3FB] text-[#0A6CA8]">
              <ScrollText size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-ink-800">奥蓝门户 · 学业事务</span>
              <span className="mt-0.5 block text-[8.5px] text-ink-400">请假审批 · 在读证明 · 成绩单办理进度</span>
            </span>
            <Tag color="#0A6CA8" bg="#EAF3FB">
              已联通
            </Tag>
          </button>
          <button
            onClick={() => navigate('/grades')}
            className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left active:bg-hohai-50/60"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0E6B4F]">
              <BadgeCheck size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold text-ink-800">成绩单与 GPA</span>
              <span className="mt-0.5 block text-[8.5px] text-ink-400">教务处同步 · 自动绩点计算</span>
            </span>
          </button>
        </Card>

        {/* 海宝皮肤 */}
        <SectionHeader
          className="mt-4"
          title="海宝皮肤"
          subtitle={`已解锁 ${skins.length}/${HAIBAO_SKINS.length} 套`}
          icon={<Sparkles size={13} className="text-[#C8A24A]" />}
        />
        <Card className="flex items-center gap-2 p-3">
          <Live2DHaiBao skin={user.avatarSkin} size={92} bubbleAlign="left" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-ink-900">白鹭「海宝」</div>
            <p className="mt-0.5 text-[8.5px] leading-relaxed text-ink-400">
              点一下海宝会说话；在福利商城兑换对应皮肤即可解锁换装。
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {HAIBAO_SKINS.map((s) => {
                const owned = skins.includes(s.id);
                const active = user.avatarSkin === s.id;
                return (
                  <button
                    key={s.id}
                    disabled={!owned}
                    onClick={() => {
                      const res = setHaiBaoSkin(s.id);
                      toast(res.ok ? `海宝已换装「${s.name}」` : res.message, res.ok ? 'success' : 'error');
                      if (res.ok) bump();
                    }}
                    className={cn(
                      'flex items-center gap-1 rounded-full border px-2 py-[3px] text-[8.5px] font-medium',
                      active
                        ? 'border-hohai-600 bg-hohai-50 text-hohai-700'
                        : owned
                          ? 'border-hohai-100 bg-white text-ink-600'
                          : 'border-hohai-50 bg-hohai-50/50 text-ink-300',
                    )}
                  >
                    <i className="h-2 w-2 rounded-full" style={{ background: s.accent }} />
                    {s.name}
                    {active ? ' · 使用中' : owned ? '' : ' · 未解锁'}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* AI 引擎设置 */}
        <SectionHeader
          className="mt-4"
          title="AI 引擎设置"
          subtitle="云端智谱 · 本地兜底 · 双端防 429"
          icon={<Sparkles size={13} className="text-hohai-600" />}
        />
        <Card className="overflow-hidden">
          <button
            onClick={() => setEngineOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2.5 active:bg-hohai-50/60"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink-800">
              {aiOnline ? (
                <Wifi size={13} className="text-[#0E6B4F]" />
              ) : (
                <WifiOff size={13} className="text-[#B45309]" />
              )}
              {aiOnline ? aiMode : '当前为本地引擎'}
              <Tag color={aiOnline ? '#0E6F5C' : '#B45309'} bg={aiOnline ? '#ECFDF5' : '#FFF7ED'}>
                {aiOnline ? '云端可用' : '静态可用'}
              </Tag>
            </span>
            <ChevronDown size={14} className={cn('text-ink-300 transition-transform', engineOpen && 'rotate-180')} />
          </button>
          {engineOpen && (
            <div className="space-y-2.5 border-t border-hohai-50 px-3 py-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <div className="rounded-xl bg-hohai-50/70 px-2 py-1.5">
                  <div className="text-[8.5px] text-ink-400">云端模型</div>
                  <div className="mt-0.5 text-[10px] font-semibold text-ink-700">
                    {aiOnline ? '智谱 glm-4-flash' : '未启用云端'}
                  </div>
                  <div className="mt-0.5 text-[7.5px] text-ink-300">串行队列 · 备用 glm-4.7-flash / glm-z1-flash</div>
                </div>
                <div className="rounded-xl bg-[#ECFDF5] px-2 py-1.5">
                  <div className="text-[8.5px] text-[#0E6B4F]">本地引擎</div>
                  <div className="mt-0.5 text-[10px] font-semibold text-[#0E6B4F]">on-campus-engine</div>
                  <div className="mt-0.5 text-[7.5px] text-[#0E6B4F]/70">零 429 · 断网可用</div>
                </div>
              </div>

              <div>
                <div className="mb-1 text-[9.5px] font-semibold text-ink-600">智谱 API Key（选填）</div>
                <input
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  type="password"
                  placeholder="sk-... 仅保存在当前浏览器 sessionStorage"
                  className={inputClass}
                />
                <div className="mt-1.5 flex gap-1.5">
                  <PrimaryButton className="flex-1" variant="soft" onClick={saveKey}>
                    保存到本会话
                  </PrimaryButton>
                  <PrimaryButton
                    className="flex-1"
                    variant="ghost"
                    disabled={testing}
                    onClick={() => {
                      void testEngine();
                    }}
                  >
                    {testing ? '测试中…' : '测试连通'}
                  </PrimaryButton>
                </div>
                {testResult && <p className="mt-1 rounded-lg bg-hohai-50 px-2 py-1 text-[8.5px] leading-relaxed text-ink-500">{testResult}</p>}
                <p className="mt-1 text-[8px] leading-relaxed text-ink-300">
                  不填 Key 也能完整演示：网关或后端在线时走云端队列，否则自动使用本地实时引擎。本地演示数据保存在当前浏览器 localStorage。
                </p>
              </div>

              <button
                onClick={() => setResetOpen(true)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] py-2 text-[10.5px] font-semibold text-danger active:scale-[0.99]"
              >
                <RefreshCw size={12} />
                一键恢复初始演示数据
              </button>
            </div>
          )}
        </Card>

        {/* 版本信息 */}
        <SectionHeader
          className="mt-4"
          title="版本信息"
          subtitle={`${APP_NAME} v${APP_VERSION} · ${APP_BUILD}`}
          icon={<BadgeCheck size={13} className="text-hohai-600" />}
        />
        <Card className="divide-y divide-hohai-50">
          <InfoRow label="版本号" value={APP_VERSION} />
          <InfoRow label="构建时间" value={APP_BUILD} />
          <InfoRow label="当前身份" value={ROLE_META[role].label} />
          <InfoRow label="入校时间" value={formatRelative(user.createdAt)} />
        </Card>

        <Card className="mt-2 overflow-hidden">
          <button
            onClick={() => setHistoryOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2.5 active:bg-hohai-50/60"
          >
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-ink-800">
              <ScrollText size={12} className="text-hohai-500" />
              更新日志
              <Tag>{VERSION_HISTORY.length} 个版本</Tag>
            </span>
            <ChevronDown size={14} className={cn('text-ink-300 transition-transform', historyOpen && 'rotate-180')} />
          </button>
          {historyOpen && (
            <div className="space-y-2.5 border-t border-hohai-50 px-3 py-2.5">
              {VERSION_HISTORY.map((v) => (
                <div key={v.version}>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10.5px] font-bold text-ink-800">v{v.version}</span>
                    <Tag color={v.channel === 'stable' ? '#0E9F6E' : '#B45309'} bg={v.channel === 'stable' ? '#ECFDF5' : '#FFFBEB'}>
                      {v.channel === 'stable' ? '正式版' : '公测版'}
                    </Tag>
                    <span className="ml-auto text-[8.5px] text-ink-300">{v.date}</span>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {v.highlights.map((h) => (
                      <li key={h} className="flex gap-1 text-[9px] leading-relaxed text-ink-500">
                        <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-hohai-300" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>

        <button
          onClick={() => setQuote((prev) => pickRandomHohaiQuote(prev))}
          className="mt-3 block w-full text-center text-[8.5px] leading-relaxed text-ink-300 active:opacity-70"
        >
          {quote}
        </button>
        <div className="pb-1 pt-1 text-center text-[8.5px] leading-relaxed text-ink-300">
          Howave v{APP_VERSION}
        </div>
      </div>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)}>
        <div className="px-4 py-5">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink-900">
            <RefreshCw size={14} className="text-danger" />
            恢复初始演示数据？
          </div>
          <p className="mt-1.5 text-[10px] leading-relaxed text-ink-500">
            将清空当前账号的报修提案、积分与兑换记录，并恢复三校区默认内容。此操作不可撤销，适合演示前重置。
          </p>
          <div className="mt-3 flex gap-2">
            <PrimaryButton className="flex-1" variant="soft" onClick={() => setResetOpen(false)}>
              取消
            </PrimaryButton>
            <PrimaryButton className="flex-1" onClick={doReset}>
              确认恢复
            </PrimaryButton>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <span className="shrink-0 text-[10px] text-ink-400">{label}</span>
      <span className="min-w-0 truncate text-right text-[10px] font-medium text-ink-700">{value}</span>
    </div>
  );
}
