import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  LocateFixed,
  MapPin,
  QrCode,
  Search,
  Sparkles,
  X,
  ArrowUpRight,
} from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { CAMPUS_LIST, haversineKm, type GeoPoint } from '../shared/campusGeoConfig';
import { CAMPUS_SHORT, cn } from '../shared/utils';
import { QUICK_SEARCHES } from '../shared/constants';
import { searchAll } from '../services/dataService';
import { Sheet } from './ui';
import { logger } from '../services/logger';

export function TopBar() {
  const { campusId, switchCampus, unread, user, setPasscodeOpen, setAiOpen, toast } = useApp();
  const navigate = useNavigate();
  const [campusOpen, setCampusOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [locating, setLocating] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const campus = CAMPUS_LIST.find((c) => c.id === campusId)!;
  const hits = useMemo(() => (query.trim() ? searchAll(query, campusId) : []), [query, campusId]);

  const locate = () => {
    if (!navigator.geolocation) {
      toast('当前浏览器不支持定位，请手动选择校区', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const point: GeoPoint = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const ranked = CAMPUS_LIST.map((c) => ({ c, km: haversineKm(point, c.center) })).sort((a, b) => a.km - b.km);
        const nearest = ranked[0];
        setLocating(false);
        if (nearest.km > 50) {
          toast(`当前位于校外（距最近校区 ${Math.round(nearest.km)}km），已保留默认体验校区，可一键模拟三校区切换`, 'info');
          logger.warn('geo', '定位超出 50km', { km: nearest.km });
          return;
        }
        switchCampus(nearest.c.id);
        setCampusOpen(false);
        toast(`已自动定位到${nearest.c.name}（${nearest.km.toFixed(1)}km）`, 'success');
      },
      () => {
        setLocating(false);
        toast('定位未授权，可手动模拟校区切换', 'error');
      },
      { timeout: 8000, maximumAge: 60000 },
    );
  };

  return (
    <header className="relative overflow-visible">
      <div
        className="hohai-gradient px-3 pb-4 pt-3"
        style={{ paddingTop: 'calc(var(--app-safe-top) + 8px)' }}
      >
        <div className="mb-2.5 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
          <button
            onClick={() => setCampusOpen(true)}
            className="flex shrink-0 items-center gap-1 justify-self-start whitespace-nowrap rounded-full bg-white/16 py-1.5 pl-2.5 pr-2 text-[12.5px] font-semibold text-white backdrop-blur active:scale-95 max-[380px]:pl-2 max-[380px]:pr-1.5 max-[380px]:text-[11.5px]"
          >
            <MapPin size={14} />
            {campus.name}
            <ChevronDown size={14} className="opacity-80" />
          </button>

          <div className="select-none justify-self-center px-1 text-center leading-none">
            <div className="whitespace-nowrap text-[13.5px] font-black tracking-[0.14em] text-white">水之子</div>
            <div className="mt-[3px] text-[7px] font-bold tracking-[0.26em] text-white/65">HOWAVE</div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 justify-self-end">
            <button
              onClick={() => navigate('/messages')}
              className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/16 p-1.5 text-white active:scale-95"
              aria-label="消息"
            >
              <Bell size={16} />
              {unread > 0 && (
                <span className="pointer-events-none absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white ring-1 ring-hohai-700">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </button>
            <button
              onClick={() => setPasscodeOpen(true)}
              className="flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-white px-2 text-[11px] font-bold text-hohai-700 active:scale-95 max-[380px]:px-1.5 max-[380px]:text-[10px]"
            >
              <QrCode size={13} />
              刷码
            </button>
          </div>
        </div>

        <div className="relative">
          <div className="flex items-center gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl bg-white px-3 py-2.5 shadow-[0_8px_24px_-16px_rgba(0,0,0,0.6)]">
            <Search size={15} className="shrink-0 text-ink-400" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜菜牌 / 余座 / 社团 / 福利"
              className="min-w-0 flex-1 bg-transparent pr-1 text-[12.5px] text-ink-800 placeholder:text-ink-300"
            />
            {query && (
              <button onClick={() => setQuery('')} className="text-ink-300">
                <X size={14} />
              </button>
            )}
            </div>
            <button
              onClick={() => setAiOpen(true)}
              className="flex h-[38px] shrink-0 items-center gap-1 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#FFD98A] to-[#FFB74D] px-2.5 text-[10.5px] font-bold text-[#5A3600] shadow-[0_6px_16px_-8px_rgba(0,0,0,0.5)] active:scale-95"
            >
              <Sparkles size={13} />
              AI百事通
            </button>
          </div>

          {query.trim() ? (
            <div className="absolute inset-x-0 top-[46px] z-40 max-h-[320px] overflow-y-auto rounded-xl bg-white p-1.5 shadow-float animate-popIn">
              {hits.length === 0 ? (
                <div className="px-3 py-6 text-center text-[11.5px] text-ink-400">未找到「{query}」，试试「今日自选菜」</div>
              ) : (
                hits.map((hit) => (
                  <button
                    key={`${hit.group}-${hit.id}`}
                    onClick={() => {
                      navigate(hit.route);
                      setQuery('');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left active:bg-hohai-50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[12.5px] font-medium text-ink-800">{hit.title}</span>
                        {hit.campusId && hit.campusId !== campusId && (
                          <span className="shrink-0 rounded bg-hohai-50 px-1 text-[9px] font-semibold text-hohai-600">
                            {CAMPUS_SHORT[hit.campusId]}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-ink-400">{hit.group} · {hit.subtitle}</div>
                    </div>
                    <ArrowUpRight size={13} className="text-ink-300" />
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-3 overflow-x-auto whitespace-nowrap no-scrollbar">
              {QUICK_SEARCHES.map((word) => (
                <button
                  key={word}
                  onClick={() => {
                    setQuery(word);
                    inputRef.current?.focus();
                  }}
                  className="shrink-0 whitespace-nowrap rounded-full bg-white/14 px-2.5 py-1 text-[10.5px] text-white/90 backdrop-blur active:scale-95"
                >
                  {word}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <Sheet open={campusOpen} onClose={() => setCampusOpen(false)} title="校区切换 · 模拟定位">
        <p className="mb-2 rounded-xl bg-hohai-50 px-3 py-2 text-[10.5px] leading-relaxed text-ink-500">
          首次打开默认展示江宁校区，不会自动弹 GPS 授权。切换仅影响浏览范围，不会修改你的常驻宿舍（{CAMPUS_SHORT[user.homeCampusId]}）。
        </p>
        <div className="space-y-1.5">
          {CAMPUS_LIST.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                switchCampus(c.id);
                setCampusOpen(false);
                toast(`已切换到${c.name}`, 'success');
              }}
              className={cn(
                'flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-left',
                c.id === campusId ? 'border-hohai-300 bg-hohai-50' : 'border-hohai-100 bg-white',
              )}
            >
              <div>
                <div className="text-[12.5px] font-semibold text-ink-800">{c.name}</div>
                <div className="mt-0.5 text-[10px] text-ink-400">{c.address}</div>
              </div>
              <span
                className={cn(
                  'rounded-full px-2 py-1 text-[10px] font-semibold',
                  c.id === campusId ? 'bg-hohai-700 text-white' : 'bg-hohai-50 text-hohai-600',
                )}
              >
                {c.id === campusId ? '当前浏览' : '模拟定位'}
              </span>
            </button>
          ))}
        </div>
        <button
          onClick={locate}
          disabled={locating}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-hohai-300 py-2.5 text-[12px] font-semibold text-hohai-700 active:scale-[0.99] disabled:opacity-60"
        >
          <LocateFixed size={15} className={cn(locating && 'animate-spin')} />
          {locating ? '正在定位…' : '自动定位最近校区'}
        </button>
      </Sheet>
    </header>
  );
}
