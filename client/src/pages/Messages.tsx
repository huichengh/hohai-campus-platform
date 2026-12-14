import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  Building2,
  CheckCheck,
  ChevronRight,
  Gift,
  GraduationCap,
  Info,
  Lightbulb,
  Settings2,
  UtensilsCrossed,
} from 'lucide-react';
import { BackHeader, Card, EmptyState, Tag } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { APP_VERSION, VERSION_HISTORY } from '../shared/version';
import { cn, formatRelative } from '../shared/utils';
import { listAchievements, listNotifications, markAllRead } from '../services/dataService';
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
  const { user, rev, bump, toast, showAchievement } = useApp();
  const [filter, setFilter] = useState<'all' | 'dish' | 'dorm' | 'progress'>('all');

  const notifications = useMemo(() => listNotifications(user.id), [rev, user.id]);
  const achievements = useMemo(() => listAchievements(), [rev]);
  const unread = notifications.filter((n) => !n.read).length;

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
    markAllRead(user.id);
    bump();
    if (meta.route) {
      toast(`已标记全部为已读 · 前往${meta.label}`, 'success');
      navigate(meta.route);
      return;
    }
    toast('已全部标记为已读', 'success');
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
        <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 shadow-sm">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-600">
            <Info size={14} />
          </span>
          <p className="text-[10px] leading-snug text-ink-500">
            点击任意通知会标记全部为已读，并跳转到对应功能页；未读消息带蓝点提醒。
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
                onClick={() => showAchievement(a)}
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
