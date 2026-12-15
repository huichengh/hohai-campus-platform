import { Outlet, useLocation } from 'react-router-dom';
import { BottomNav } from './BottomNav';
import { JudgeGuide } from './JudgeGuide';
import { PassCodeModal } from './PassCodeModal';
import { AiDrawer } from './AiDrawer';
import { AchievementModal } from './AchievementModal';
import { BootSplash } from './BootSplash';
import { Toasts } from './Toasts';
import { APP_BUILD, APP_VERSION } from '../shared/version';
import { cn } from '../shared/utils';

export function Shell() {
  const location = useLocation();

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#E8F1F9] lg:flex lg:items-center lg:justify-center lg:py-5">
      <JudgeGuide />

      <div
        className={cn(
          'relative mx-auto flex h-[100dvh] w-full max-w-[420px] flex-col overflow-hidden bg-hohai-50 [transform:translateZ(0)]',
          'lg:h-[calc(100dvh-40px)] lg:max-h-[900px] lg:rounded-[42px] lg:border-[10px] lg:border-[#0B1B2B]',
          'lg:shadow-[0_50px_100px_-45px_rgba(11,27,43,0.65)]',
        )}
      >
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-[1200] hidden h-[18px] w-[86px] -translate-x-1/2 rounded-full bg-[#0B1B2B] lg:block" />
        <div
          key={location.pathname + location.search}
          data-scroll-container
          className="flex-1 overflow-y-auto overscroll-y-contain pb-28 hide-scrollbar"
        >
          <Outlet />
        </div>
        <BottomNav />
        <BootSplash />
      </div>

      <PassCodeModal />
      <AiDrawer />
      <AchievementModal />
      <Toasts />

      <div className="fixed right-6 top-6 z-40 hidden items-center gap-2 rounded-full border border-white/70 bg-white/80 px-3 py-1.5 text-[10px] shadow-soft backdrop-blur lg:flex">
        <span className="font-bold text-hohai-700">水之子 Howave</span>
        <span className="tnum text-ink-400">v{APP_VERSION} · {APP_BUILD}</span>
      </div>
    </div>
  );
}
