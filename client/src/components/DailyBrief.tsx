import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, ChevronRight, Sparkles } from 'lucide-react';
import { Sheet, PrimaryButton } from './ui';
import { useApp } from '../store/AppProvider';
import { getDailyBrief } from '../services/dailyBrief';

/** 首页单行早报胶囊：默认折叠，绝不挤占首屏 */
export function DailyBriefPill() {
  const navigate = useNavigate();
  const { campusId, rev, user, role } = useApp();
  const [open, setOpen] = useState(false);
  const brief = useMemo(
    () => getDailyBrief(campusId, user.id, role, user.homeCampusId),
    [campusId, rev, user.id, role, user.homeCampusId],
  );

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-1.5 rounded-full bg-white/95 px-3 py-[7px] text-left shadow-soft active:scale-[0.99]"
      >
        <Sparkles size={11} className="shrink-0 text-hohai-600" />
        <span className="shrink-0 text-[10px] font-bold text-hohai-700">今日早报</span>
        <span className="min-w-0 flex-1 truncate text-[10px] text-ink-500">{brief.summary}</span>
        <ChevronRight size={12} className="shrink-0 text-ink-300" />
      </button>

      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="✨ AI 每日校园早报"
        footer={
          <PrimaryButton className="w-full" variant="soft" onClick={() => setOpen(false)}>
            收起早报
          </PrimaryButton>
        }
      >
        <p className="rounded-lg bg-hohai-50 px-2.5 py-2 text-[9.5px] leading-relaxed text-hohai-700">
          基于你的真实课表、订阅与校区数据实时聚合，仅保留与今天最相关的提醒。
        </p>
        <div className="mt-2 space-y-1.5">
          {brief.items.map((item) => (
            <div key={item.id} className="rounded-xl border border-hohai-100 bg-white px-2.5 py-2">
              <p className="text-[10.5px] leading-relaxed text-ink-700">{item.text}</p>
              <div className="mt-1 flex justify-end">
                <button
                  onClick={() => {
                    setOpen(false);
                    navigate(item.route);
                  }}
                  className="flex items-center gap-0.5 rounded-md bg-hohai-50 px-2 py-1 text-[9px] font-semibold text-hohai-700 active:scale-95"
                >
                  {item.cta}
                  <ArrowUpRight size={10} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** AI 百事通抽屉顶部同步展示的紧凑早报 */
export function DailyBriefStrip() {
  const navigate = useNavigate();
  const { campusId, rev, setAiOpen, user, role } = useApp();
  const brief = useMemo(
    () => getDailyBrief(campusId, user.id, role, user.homeCampusId),
    [campusId, rev, user.id, role, user.homeCampusId],
  );

  return (
    <div className="rounded-xl bg-white/90 px-2.5 py-2 shadow-soft">
      <div className="flex items-center gap-1 text-[10px] font-bold text-hohai-700">
        <Sparkles size={11} />
        今日早报
        <span className="ml-auto font-normal text-ink-300">{brief.items.length} 条</span>
      </div>
      <div className="mt-1 space-y-1">
        {brief.items.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setAiOpen(false);
              navigate(item.route);
            }}
            className="flex w-full items-center gap-1 text-left active:opacity-70"
          >
            <i className="h-1 w-1 shrink-0 rounded-full bg-hohai-400" />
            <span className="min-w-0 flex-1 truncate text-[9.5px] text-ink-500">{item.text}</span>
            <ArrowUpRight size={10} className="shrink-0 text-ink-300" />
          </button>
        ))}
      </div>
    </div>
  );
}
