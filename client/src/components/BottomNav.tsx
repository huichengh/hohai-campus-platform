import { NavLink } from 'react-router-dom';
import { Compass, GraduationCap, House, Store, UserRound } from 'lucide-react';
import { cn } from '../shared/utils';

/** 底部 5 Tab：首页 | 广场 | 我的（正中 C 位） | 集市 | 学业 */
const tabs = [
  { to: '/', label: '首页', icon: House },
  { to: '/square', label: '广场', icon: Compass },
  { to: '/profile', label: '我的', icon: UserRound, center: true },
  { to: '/market', label: '集市', icon: Store },
  { to: '/academics', label: '学业', icon: GraduationCap },
];

export function BottomNav() {
  return (
    <nav className="relative z-[1000] shrink-0 border-t border-hohai-100/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
      <div className="flex h-[58px] items-stretch">
        {tabs.map((tab) =>
          tab.center ? (
            <NavLink
              key={tab.to}
              to={tab.to}
              className="relative flex flex-1 flex-col items-center justify-end pb-1.5"
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'absolute -top-5 flex h-[52px] w-[52px] items-center justify-center rounded-full text-white',
                      'bg-gradient-to-br from-[#00A6D6] via-[#0B6FB5] to-[#004B97]',
                      'shadow-[0_10px_22px_-8px_rgba(0,75,151,0.85)] ring-4 ring-white transition-transform',
                      isActive ? 'scale-105' : 'active:scale-95',
                    )}
                  >
                    <tab.icon size={23} strokeWidth={2.2} />
                  </span>
                  <span
                    className={cn(
                      'text-[10px] leading-none',
                      isActive ? 'font-bold text-hohai-700' : 'font-medium text-ink-400',
                    )}
                  >
                    {tab.label}
                  </span>
                </>
              )}
            </NavLink>
          ) : (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.to === '/'}
              className={({ isActive }) =>
                cn(
                  'relative flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors',
                  isActive ? 'text-hohai-700' : 'text-ink-400',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <tab.icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                  <span className={cn('text-[10px] leading-none', isActive ? 'font-semibold' : 'font-normal')}>
                    {tab.label}
                  </span>
                  {isActive && (
                    <span className="absolute top-0 h-[3px] w-6 rounded-b-full bg-gradient-to-r from-hohai-700 to-hohai-400" />
                  )}
                </>
              )}
            </NavLink>
          ),
        )}
      </div>
    </nav>
  );
}
