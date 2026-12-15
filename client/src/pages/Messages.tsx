import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  BookOpen,
  Building2,
  CalendarPlus,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Gift,
  GraduationCap,
  Info,
  Lightbulb,
  Settings2,
  UtensilsCrossed,
  Users,
  Vote,
} from 'lucide-react';
import { BackHeader, Card, EmptyState, ProgressBar, Tag } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { APP_VERSION, VERSION_HISTORY } from '../shared/version';
import { cn, formatRelative } from '../shared/utils';
import {
  castClassVote,
  classRelayRoster,
  confirmClassGroup,
  listAchievements,
  listClassGroups,
  listClassHomework,
  listClassVotes,
  listNotifications,
  markAllRead,
  markNotificationRead,
  scheduleClassHomework,
} from '../services/dataService';
import type { AppNotification } from '../shared/types';
import type { LucideIcon } from 'lucide-react';

const KIND_META: Record<
  AppNotification['kind'],
  { label: string; icon: LucideIcon; color: string; bg: string; route?: string }
> = {
  dish: { label: '食堂', icon: UtensilsCrossed, color: '#B45309', bg: '#FFF7ED', route: '/canteen/self-select' },
  dorm: { label: '宿管', icon: Building2, color: '#0A6CA8', bg: '#EAF3FB', route: '/dorm-life' },
  welfare: { label: '福利', icon: Gift, color: '#9D174D', bg: '#FDF2F8', route: '/welfare' },
  academic: { label: '学业', icon: GraduationCap, color: '#335E8C', bg: '#EEF2FF', route: '/academics?tab=career' },
  proposal: { label: '提案', icon: Lightbulb, color: '#92600A', bg: '#FFF7E6', route: '/repair-proposal' },
  system: { label: '系统', icon: Settings2, color: '#51677D', bg: '#F1F5F9' },
};

const LATEST_VERSION = VERSION_HISTORY[0];

export function Messages() {
  const navigate = useNavigate();
  const { user, role, rev, bump, toast, showAchievement } = useApp();
  const [filter, setFilter] = useState<'all' | 'dish' | 'dorm' | 'progress'>('all');
  const [openGroup, setOpenGroup] = useState<string | null>(null);

  const canUseClass = role === 'student' || role === 'teacher';
  const notifications = useMemo(() => listNotifications(user.id), [rev, user.id]);
  const achievements = useMemo(() => listAchievements(), [rev]);
  const classGroups = useMemo(
    () => (canUseClass ? listClassGroups(user.homeCampusId) : []),
    [rev, user.homeCampusId, canUseClass],
  );
  /* 先统计本人真实待确认总数（confirmed < need 且我未确认），再截断展示 */
  const pendingGroups = classGroups.filter(
    (g) => g.confirmed < g.need && !(g.confirmedBy ?? []).includes(user.id),
  );
  const groups = pendingGroups.slice(0, 2);
  const homework = useMemo(() => (canUseClass ? listClassHomework() : []), [rev, canUseClass]);
  const nextHomework = homework.find((h) => !h.scheduled);
  const unread = notifications.filter((n) => !n.read).length;
  const vote = useMemo(() => (canUseClass ? listClassVotes(user.homeCampusId)[0] : undefined), [rev, canUseClass, user.homeCampusId]);

  const onConfirm = (recordId: string) => {
    const res = confirmClassGroup(recordId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onHomework = () => {
    if (!nextHomework) {
      toast('本班作业已全部加入课表', 'info');
      return;
    }
    const res = scheduleClassHomework(nextHomework);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const onVote = (optionId: string) => {
    if (!vote) return;
    const res = castClassVote(optionId, vote.id, user.homeCampusId);
    toast(res.message, res.ok ? 'success' : 'error');
    if (res.ok) bump();
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'dish') return n.kind === 'dish';
    if (filter === 'dorm') return n.kind === 'dorm';
    return ['proposal', 'academic', 'welfare', 'system'].includes(n.kind);
  });

  const readAll = () => {
    markAllRead(user.id);
    toast('已全部标记为已读', 'success');
    bump();
  };

  const openNotify = (n: AppNotification) => {
    const meta = KIND_META[n.kind];
    markNotificationRead(n.id);
    bump();
    /* 精确路由：优先通知自带 route，其次按标题 / 类型关键词匹配，最后回退分类默认页 */
    const text = `${n.title} ${n.body}`;
    const target =
      n.route ??
      (/空教室|请假|奖助|盖章|报销|奥蓝/.test(text)
        ? '/aolan'
        : /班级通知|接龙|班级群|群作业/.test(text)
          ? '/class-group'
          : /攻略|建议|课程/.test(text)
            ? '/academics?tab=courses'
            : /宣讲|投递|校招|岗位/.test(text)
              ? '/academics?tab=career'
              : meta.route);
    if (target) {
      toast(`已标记为已读 · 前往${meta.label}`, 'success');
      navigate(target);
      return;
    }
    toast('已标记为已读', 'success');
  };

  return (
    <div className="pb-6">
      <BackHeader
        title="消息中心"
        subtitle={`${unread} 条未读 · 共 ${notifications.length} 条`}
        onBack={() => navigate(-1)}
        right={
          <button
            onClick={readAll}
            disabled={unread === 0}
            className="flex items-center gap-1 rounded-lg bg-hohai-50 px-2.5 py-1.5 text-[10.5px] font-semibold text-hohai-700 active:scale-95 disabled:opacity-40"
          >
            <CheckCheck size={12} />
            全部已读
          </button>
        }
      />

      <div className="px-3 pt-2">
        {canUseClass && classGroups.length > 0 && (
          <Card className="mb-2.5 p-3">
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-1.5">
                <Users size={13} className="shrink-0 text-hohai-600" />
                <button
                  onClick={() => navigate('/class-group')}
                  className="truncate text-left text-[12px] font-bold text-ink-900"
                >
                  班级群协作 · 收到请回复
                </button>
                <ChevronRight size={12} className="shrink-0 text-ink-300" />
              </div>
              <Tag color={pendingGroups.length ? '#B45309' : '#0E6B4F'} bg={pendingGroups.length ? '#FFF7E6' : '#ECFDF5'}>
                {pendingGroups.length ? `${pendingGroups.length} 条待确认` : '全部已确认'}
              </Tag>
            </div>
            {groups.length > 0 ? (
              <div className="mt-2 space-y-2">
                {groups.map((g) => (
                <div key={g.recordId} className="rounded-xl bg-hohai-50/70 px-2.5 py-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold text-ink-800">{g.title}</div>
                      <div className="mt-0.5 truncate text-[9px] text-ink-400">
                        {g.groupName} · 截止 {g.deadline}
                      </div>
                    </div>
                    <button
                      onClick={() => onConfirm(g.recordId)}
                      className="flex shrink-0 items-center gap-0.5 rounded-md bg-hohai-700 px-2 py-1 text-[9px] font-semibold text-white active:scale-95"
                    >
                      <Check size={10} />
                      收到确认
                    </button>
                  </div>
                  <button
                    onClick={() => setOpenGroup(openGroup === g.recordId ? null : g.recordId)}
                    className="mt-1.5 flex w-full items-center gap-2"
                  >
                    <ProgressBar value={(g.confirmed / g.need) * 100} height={4} className="flex-1" />
                    <span className="tnum shrink-0 text-[9px] font-semibold text-hohai-700">
                      {g.confirmed}/{g.need}
                    </span>
                    <ChevronDown
                      size={11}
                      className={cn('shrink-0 text-ink-300 transition', openGroup === g.recordId && 'rotate-180')}
                    />
                  </button>
                  {openGroup === g.recordId && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span className="text-[8.5px] text-ink-400">未确认：</span>
                      {classRelayRoster(g, user.id).unconfirmedNames.map((name) => (
                        <span key={name} className="rounded-full bg-white px-1.5 py-[1px] text-[8.5px] text-ink-500 shadow-sm">
                          {name}
                        </span>
                      ))}
                      {g.need - g.confirmed <= 0 && <span className="text-[8.5px] text-[#0E9F6E]">已全部确认</span>}
                    </div>
                  )}
                  <div className="mt-1 text-[8.5px] text-ink-300">点击进度查看未确认名单，确认后自动同步班级群</div>
                </div>
              ))}
              </div>
            ) : (
              <div className="mt-2 rounded-xl bg-[#ECFDF5] px-2.5 py-2 text-[9.5px] leading-relaxed text-[#0E6B4F]">
                本班接龙已全部确认。投票、作业转课表与资料入口仍保留在下方，随时可用。
              </div>
            )}

            {/* 班级群小工具：作业转日程 / 轻投票 / 复习资料 */}
            <div className="mt-2 space-y-1.5">
              {nextHomework ? (
                <div className="flex items-center gap-2 rounded-xl bg-white px-2 py-1.5">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#FFF7E6] text-[#B45309]">
                    <CalendarPlus size={12} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] font-semibold text-ink-700">{nextHomework.title}</div>
                    <div className="text-[8.5px] leading-none text-ink-400">{nextHomework.deadline} 截止 · 班级群置顶</div>
                  </div>
                  <button
                    onClick={onHomework}
                    className="shrink-0 rounded-md bg-hohai-700 px-2 py-1 text-[8.5px] font-semibold text-white active:scale-95"
                  >
                    转入课表日程
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-white px-2 py-1.5 text-[9.5px] text-[#0E6B4F]">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#ECFDF5]">
                    <CalendarPlus size={12} />
                  </span>
                  本班群作业已全部加入课表
                </div>
              )}

              {vote && (
                <div className="rounded-xl bg-white px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <Vote size={11} className="text-hohai-600" />
                    <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-ink-700">
                      班级轻投票 · {vote.title}
                    </span>
                    <span className="shrink-0 text-[8px] text-ink-300">{vote.mine ? '已投票' : '点击即投'}</span>
                  </div>
                  <div className="mt-1.5 flex gap-1">
                    {vote.options.map((o) => (
                      <button
                        key={o.id}
                        disabled={!!vote.mine}
                        onClick={() => onVote(o.id)}
                        className={cn(
                          'flex flex-1 items-center justify-center gap-1 rounded-md px-1 py-1 text-[8.5px] font-medium',
                          vote.mine === o.id ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-700',
                          vote.mine && vote.mine !== o.id && 'opacity-50',
                        )}
                      >
                        <span className="truncate">{o.label}</span>
                        <span className="tnum shrink-0 font-bold">{o.count}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => navigate('/academics?tab=resources')}
                className="flex w-full items-center gap-2 rounded-xl bg-white px-2 py-1.5 active:scale-[0.99]"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#EEF2FF] text-[#335E8C]">
                  <BookOpen size={12} />
                </span>
                <span className="min-w-0 flex-1 truncate text-left text-[10px] font-semibold text-ink-700">
                  群共享复习资料 · 课程重点与往年真题
                </span>
                <ChevronRight size={12} className="shrink-0 text-ink-300" />
              </button>
            </div>
          </Card>
        )}

        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
            <Info size={14} />
          </span>
          <p className="text-[10px] leading-snug text-ink-500">
            点击任意通知仅将该条标记为已读，并跳转到对应功能页；右上角「全部已读」可一键清空未读。
          </p>
        </div>

        <div className="mt-2.5 flex items-center gap-1.5">
          {(
            [
              { key: 'all', label: '全部', count: notifications.length },
              { key: 'dish', label: '本命菜', count: notifications.filter((n) => n.kind === 'dish').length },
              { key: 'dorm', label: '宿管', count: notifications.filter((n) => n.kind === 'dorm').length },
              {
                key: 'progress',
                label: '进度',
                count: notifications.filter((n) => ['proposal', 'academic', 'welfare', 'system'].includes(n.kind)).length,
              },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={cn(
                'rounded-full px-2.5 py-1 text-[10px] font-semibold transition',
                filter === f.key ? 'bg-hohai-700 text-white' : 'bg-white text-ink-500 shadow-sm',
              )}
            >
              {f.label} · {f.count}
            </button>
          ))}
        </div>

        <div className="mt-2.5 space-y-2.5">
          {filtered.length === 0 ? (
            <EmptyState icon={<CheckCheck size={24} />} title="暂无此类消息" desc="食堂推送、福利到账与学业提醒都会出现在这里" />
          ) : (
            filtered.map((n) => {
              const meta = KIND_META[n.kind];
              const Icon = meta.icon;
              return (
                <Card key={n.id} className="p-3" onClick={() => openNotify(n)}>
                  <div className="flex gap-2.5">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ background: meta.bg, color: meta.color }}
                    >
                      <Icon size={16} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12px] font-semibold text-ink-900">{n.title}</span>
                        {!n.read && <i className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0B84C0]" />}
                      </div>
                      <p className="mt-0.5 line-2 text-[10.5px] leading-relaxed text-ink-500">{n.body}</p>
                      <div className="mt-1 flex items-center justify-between text-[9px] text-ink-300">
                        <span>{meta.label}通知</span>
                        <span>{formatRelative(n.createdAt)}</span>
                      </div>
                    </div>
                    <ChevronRight size={14} className="self-center text-ink-300" />
                  </div>
                </Card>
              );
            })
          )}
        </div>

        <Card className="mt-3 p-3">
          <div className="flex items-center gap-1.5">
            <Award size={14} className="text-[#C8A24A]" />
            <span className="text-[12.5px] font-bold text-ink-900">省时成就</span>
            <span className="ml-auto text-[9px] text-ink-300">已解锁 {achievements.filter((a) => a.unlocked).length}/{achievements.length}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {achievements.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  if (!a.unlocked) {
                    toast(`「${a.title}」尚未解锁：${a.desc}`, 'info');
                    return;
                  }
                  showAchievement(a);
                }}
                className={cn(
                  'rounded-xl border px-2 py-1.5 text-left active:scale-[0.98]',
                  a.unlocked ? 'border-[#FDE68A] bg-[#FFFBEB]' : 'border-hohai-50 bg-white',
                )}
              >
                <div className="flex items-center gap-1">
                  <Award size={11} className={a.unlocked ? 'text-[#B45309]' : 'text-ink-300'} />
                  <span className={cn('truncate text-[10px] font-semibold', a.unlocked ? 'text-[#92400E]' : 'text-ink-400')}>
                    {a.title}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[8px] text-ink-300">{a.unlocked ? `已解锁 · +${a.points} 浪花` : '待解锁'}</div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="mt-3 p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Info size={14} className="text-hohai-500" />
              <span className="text-[12.5px] font-bold text-ink-900">版本 v{APP_VERSION}</span>
            </div>
            <Tag color="#0A6CA8" bg="#EAF3FB">
              {LATEST_VERSION.channel === 'stable' ? '正式版' : '测试版'}
            </Tag>
          </div>
          <div className="mt-1 text-[9.5px] text-ink-400">{LATEST_VERSION.date} 更新说明</div>
          <ul className="mt-1.5 space-y-1">
            {LATEST_VERSION.highlights.slice(0, 3).map((h) => (
              <li key={h} className="flex gap-1 text-[10px] leading-relaxed text-ink-500">
                <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-hohai-400" />
                <span>{h}</span>
              </li>
            ))}
          </ul>
          <button
            onClick={() => navigate('/profile')}
            className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-hohai-50 py-2 text-[10.5px] font-semibold text-hohai-700 active:scale-[0.98]"
          >
            查看更新日志
            <ChevronRight size={12} />
          </button>
        </Card>
      </div>
    </div>
  );
}
