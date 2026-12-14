import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BadgeCheck,
  Building2,
  ChefHat,
  ChevronDown,
  KeyRound,
  RefreshCw,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Ticket,
  Waves,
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
import { HAIBAO_SKINS, LOGIN_ROLES, ROLE_META } from '../shared/constants';
import { CAMPUS_NAME, CAMPUS_SHORT, cn } from '../shared/utils';
import {
  getDorm,
  listAchievements,
  listRedemptions,
  listSkins,
  listSubscriptions,
  resetAllData,
  setHaiBaoSkin,
  staffStats,
} from '../services/dataService';
import { APP_BUILD, APP_NAME, APP_SLOGAN, APP_VERSION, VERSION_HISTORY } from '../shared/version';
import type { RoleId } from '../shared/types';

export function Profile() {
  const navigate = useNavigate();
  const { user, role, campusId, level, points, rev, bump, switchRole, toast } = useApp();
  const [studentNo, setStudentNo] = useState('');
  const [password, setPassword] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);

  const redemptions = useMemo(() => listRedemptions(), [rev]);
  const subscriptions = useMemo(() => listSubscriptions(), [rev]);
  const achievements = useMemo(() => listAchievements(), [rev]);
  const skins = useMemo(() => listSkins(), [rev]);
  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const dorm = useMemo(() => getDorm(), [rev]);
  const staff = useMemo(() => staffStats(campusId), [rev, campusId]);
  const quickSub = (r: RoleId) => {
    if (r === 'student') return `${CAMPUS_SHORT[user.homeCampusId]}${user.dormBuilding}${dorm.room}`;
    if (r === 'staff') return '食堂/宿管/物业';
    return '水文院';
  };

  const login = () => {
    if (!studentNo.trim() || !password.trim()) {
      toast('请输入学号与统一认证密码', 'error');
      return;
    }
    switchRole('student');
    toast(`${studentNo.trim()} 统一认证成功，欢迎回来`, 'success');
    setStudentNo('');
    setPassword('');
  };

  const doReset = () => {
    resetAllData();
    setResetOpen(false);
    toast('已恢复初始演示数据，即将刷新', 'success');
    window.setTimeout(() => window.location.reload(), 500);
  };

  return (
    <div className="pb-6">
      <BackHeader title="我的" subtitle="身份 · 资产 · 成就 · 福利券包" onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        {role === 'guest' ? (
          <Card className="relative overflow-hidden p-3.5">
            <HohaiPattern opacity={0.06} />
            <div className="relative">
              <div className="flex items-center gap-1.5 text-[12.5px] font-bold text-ink-900">
                <ShieldCheck size={15} className="text-hohai-600" />
                河海统一认证 · 内嵌登录
              </div>
              <p className="mt-1 text-[9.5px] leading-relaxed text-ink-400">
                登录后可提交建言、联名附议、兑换福利与点亮三校区印章。账号信息仅用于校内身份校验。
              </p>
              <div className="mt-2.5 space-y-2">
                <input
                  value={studentNo}
                  onChange={(e) => setStudentNo(e.target.value)}
                  className={inputClass}
                  placeholder="学号 · 例如 2024010101"
                  inputMode="numeric"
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
              <div className="mt-1.5 text-[8.5px] text-ink-300">
                账号 2024010101 · 也可直接选择下方身份快速进入
              </div>
            </div>
          </Card>
        ) : (
          <Card className="relative overflow-hidden border-0 bg-hohai-700 p-3.5 text-white shadow-float">
            <HohaiPattern color="#FFFFFF" opacity={0.12} />
            <div className="relative">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-[9.5px] text-white/70">
                    <ShieldCheck size={11} />
                    河海大学统一认证 · 已登录
                  </div>
                  <div className="mt-1 truncate text-[19px] font-black leading-tight">{user.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="rounded-full bg-white/20 px-2 py-[2px] text-[9px] font-semibold">
                      {ROLE_META[user.role].label}
                    </span>
                    <span className="text-[9.5px] text-white/80">{user.college}</span>
                  </div>
                  <div className="mt-1 text-[9px] text-white/65">
                    {role === 'staff' ? '工号' : '学号'} {user.studentNo} · {CAMPUS_NAME[user.homeCampusId]}
                  </div>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-[17px] font-black">
                  {ROLE_META[user.role].avatar}
                </div>
              </div>

              <div className="mt-3 rounded-xl bg-white/12 px-2.5 py-2">
                <div className="flex items-center justify-between text-[9.5px]">
                  <span className="font-semibold text-white/90">段位 · {level.current.name}</span>
                  <span className="tnum text-white/70">
                    {level.next ? `距「${level.next.name}」还差 ${Math.max(0, level.next.min - points)} 分` : '已达最高段位'}
                  </span>
                </div>
                <ProgressBar value={level.progress} color="#FFFFFF" height={5} className="mt-1.5" />
                <div className="mt-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1 text-[9px] text-white/70">
                    <Waves size={10} /> 浪花积分
                  </span>
                  <span className="tnum text-[16px] font-black leading-none">{points}</span>
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* 三端身份切换 · 单行一键直登 */}
        <SectionHeader
          className="mt-4"
          title="三端身份切换"
          subtitle="极简三端 · 单行一键直登"
          icon={<Sparkles size={13} className="text-[#C8A24A]" />}
        />
        <div className="grid grid-cols-3 gap-2">
          {LOGIN_ROLES.map((r) => {
            const meta = ROLE_META[r];
            const active = role === r;
            return (
              <button
                key={r}
                onClick={() => {
                  switchRole(r);
                  toast(`已切换为${meta.label} · ${meta.persona}`, 'success');
                }}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-2xl border bg-white px-1.5 py-2.5 shadow-soft transition active:scale-95',
                  active ? 'border-hohai-500 ring-1 ring-hohai-200' : 'border-white/80',
                )}
              >
                <span className="text-[15px] leading-none">{meta.emoji}</span>
                <span className={cn('text-[10px] font-bold leading-none', active ? 'text-hohai-700' : 'text-ink-700')}>
                  {meta.label}
                </span>
                <span className="w-full truncate text-center text-[8px] leading-none text-ink-400">
                  {meta.persona} · {quickSub(r)}
                </span>
              </button>
            );
          })}
        </div>
        <button
          onClick={() => {
            switchRole('guest');
            toast('已退出统一认证，进入游客浏览态', 'info');
          }}
          className="mt-1.5 w-full text-center text-[9px] text-ink-300 active:opacity-70"
        >
          退出登录 · 游客浏览
        </button>

        {role === 'staff' ? (
          <button
            onClick={() => navigate('/staff-workbench')}
            className="mt-2 w-full rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF7EC] text-[#B45309]">
                <Building2 size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-bold text-ink-900">后勤服务工作台</span>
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
        ) : role === 'student' ? (
          <button
            onClick={() => navigate('/dorm-life')}
            className="mt-2 flex w-full items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
              <Waves size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-bold text-ink-900">当前身份专属入口 · 宿舍水电</span>
              <span className="mt-0.5 block truncate text-[9px] text-ink-400">余量 · 账单 · 宿管公告 · 楼栋周贡献榜</span>
            </span>
            <span className="shrink-0 rounded-lg bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white">进入</span>
          </button>
        ) : role === 'teacher' ? (
          <button
            onClick={() => navigate('/academics?tab=courses')}
            className="mt-2 flex w-full items-center gap-2.5 rounded-2xl bg-white p-3 text-left shadow-soft active:scale-[0.99]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hohai-50 text-hohai-700">
              <Award size={15} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-bold text-ink-900">当前身份专属入口 · 私密建议信箱</span>
              <span className="mt-0.5 block truncate text-[9px] text-ink-400">认领课程 · 查收匿名建议</span>
            </span>
            <span className="shrink-0 rounded-lg bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white">进入</span>
          </button>
        ) : (
          <div className="mt-2 rounded-xl bg-white/70 px-3 py-2 text-[9px] text-ink-400">
            游客仅可浏览公开内容，完成统一认证后解锁全部入口与浪花积分。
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

        {/* 海宝皮肤 */}
        <SectionHeader
          className="mt-4"
          title="海宝皮肤"
          subtitle={`已解锁 ${skins.length}/${HAIBAO_SKINS.length} 套`}
          icon={<Sparkles size={13} className="text-[#C8A24A]" />}
        />
        <Card className="flex items-center gap-2 p-3">
          <Live2DHaiBao skin={user.avatarSkin} size={92} />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold text-ink-900">白鹭「海宝」</div>
            <p className="mt-0.5 text-[8.5px] leading-relaxed text-ink-400">
              点一下海宝会说话；兑换对应福利即可解锁更多河海配色。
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
                      setHaiBaoSkin(s.id);
                      bump();
                      toast(`海宝已换装「${s.name}」`, 'success');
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
          onClick={() => setResetOpen(true)}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] py-2.5 text-[11px] font-semibold text-danger active:scale-[0.99]"
        >
          <RefreshCw size={13} />
          恢复默认数据
        </button>

        <div className="mt-3 pb-1 text-center text-[8.5px] leading-relaxed text-ink-300">
          {APP_SLOGAN} · {APP_NAME}
          <br />
          校园数据实时保存，刷新页面不会丢失
        </div>
      </div>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)}>
        <div className="px-4 py-5">
          <div className="flex items-center gap-1.5 text-[13px] font-bold text-ink-900">
            <RefreshCw size={14} className="text-danger" />
            恢复默认数据？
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
