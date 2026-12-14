import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpenCheck, ChevronLeft, ChevronRight, Compass, MapPinned, RotateCcw, Send, UtensilsCrossed } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { resetAllData } from '../services/dataService';
import { APP_BUILD, APP_VERSION } from '../shared/version';
import { cn } from '../shared/utils';

const STEPS = [
  { icon: UtensilsCrossed, label: '智慧干饭闭环', desc: '拥挤度 + 自选菜牌 + 积分', to: '/canteen' },
  { icon: Send, label: '本命菜定向推送', desc: '切后勤端一键推送 → 学生铃铛 +1', to: '/canteen/self-select' },
  { icon: BookOpenCheck, label: '课程百科三赢', desc: '认领 · 考核结构 · 私密建议', to: '/academics?tab=courses' },
  { icon: MapPinned, label: '互动地图印章', desc: '真实经纬度 + 海宝 + 4 印章', to: '/campus-map' },
  { icon: Compass, label: '校园共创金点子', desc: '四步进度 + 联名附议', to: '/repair-proposal' },
];

export function JudgeGuide() {
  const [collapsed, setCollapsed] = useState(false);
  const navigate = useNavigate();
  const { toast } = useApp();

  if (collapsed) {
    return (
      <button
        onClick={() => setCollapsed(false)}
        className="fixed left-4 top-1/2 z-40 hidden -translate-y-1/2 items-center gap-1 rounded-r-xl bg-white/90 px-2 py-3 text-[11px] font-semibold text-hohai-700 shadow-soft backdrop-blur lg:flex"
      >
        <ChevronRight size={14} />
        导览
      </button>
    );
  }

  return (
    <aside className="fixed left-6 top-24 z-40 hidden w-[262px] lg:block">
      <div className="rounded-2xl border border-white/70 bg-white/85 p-3.5 shadow-float backdrop-blur-xl">
        <div className="mb-2 flex items-start justify-between">
          <div className="flex items-center gap-2">
            <img
              src="./brand-emblem.jpg"
              alt=""
              className="h-8 w-8 shrink-0 rounded-full bg-white object-cover shadow-sm ring-1 ring-hohai-100"
            />
            <div>
              <div className="text-[13px] font-black text-ink-900">评委 3 分钟体验导览</div>
              <div className="mt-0.5 text-[9.5px] text-ink-400">5 大必看闭环 · 一键直达</div>
            </div>
          </div>
          <button onClick={() => setCollapsed(true)} className="rounded-full p-1 text-ink-400 hover:bg-hohai-50">
            <ChevronLeft size={14} />
          </button>
        </div>

        <div className="space-y-1">
          {STEPS.map((step, idx) => (
            <button
              key={step.label}
              onClick={() => navigate(step.to)}
              className="group flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-hohai-50"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-hohai-50 text-hohai-700 group-hover:bg-white">
                <step.icon size={14} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11.5px] font-semibold text-ink-800">
                  {idx + 1}. {step.label}
                </span>
                <span className="block truncate text-[9px] text-ink-400">{step.desc}</span>
              </span>
              <ChevronRight size={12} className="shrink-0 text-ink-300" />
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            if (window.confirm('确认恢复初始演示数据？现场演示的积分、菜牌、通知将回到初始状态。')) {
              resetAllData();
              window.location.hash = '#/';
              window.location.reload();
            }
          }}
          className={cn(
            'mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-hohai-200 py-2',
            'text-[10.5px] font-semibold text-hohai-700 active:scale-[0.99]',
          )}
        >
          <RotateCcw size={12} />
          一键恢复初始演示数据
        </button>

        <div className="mt-2 flex items-center justify-between border-t border-hohai-50 pt-2 text-[8.5px] text-ink-400">
          <span>水之子 ShuiZhiZi</span>
          <span className="tnum">v{APP_VERSION} · {APP_BUILD}</span>
        </div>
        <div className="mt-1 text-[8px] text-ink-300">PC 宽屏专属 · 手机端自动隐藏</div>
      </div>

      <div className="mt-3 rounded-xl border border-hohai-100 bg-white/70 px-3 py-2 text-[9px] leading-relaxed text-ink-400 backdrop-blur">
        <span className="font-semibold text-hohai-700">演示小贴士：</span>
        在「我的」切换海宝 / 后勤王师傅 / 张教授三端身份；本命菜推送后切回学生端，顶部铃铛红点会实时 +1。后勤端还可在工作台发布宿管公告、流转报修工单。
      </div>
    </aside>
  );
}
