import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { HohaiPattern } from './HohaiPattern';
import { ROLE_META } from '../shared/constants';
import { CAMPUS_NAME } from '../shared/utils';
import { APP_VERSION } from '../shared/version';
import type { SessionRole } from '../shared/types';

/** 动态通行码按身份自适应命名 */
const PASS_TITLE: Record<SessionRole, string> = {
  student: '学生校园通行码',
  staff: '河海后勤服务通行码',
  teacher: '河海教工通行码',
  guest: '访客临时通行码',
};

function buildMatrix(seed: number): boolean[][] {
  const size = 21;
  let s = seed || 1;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  const matrix: boolean[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => rand() > 0.52),
  );
  const finder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y += 1) {
      for (let x = 0; x < 7; x += 1) {
        const edge = x === 0 || y === 0 || x === 6 || y === 6;
        const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
        matrix[oy + y][ox + x] = edge || core;
      }
    }
    for (let y = -1; y < 8; y += 1) {
      for (let x = -1; x < 8; x += 1) {
        if (y === -1 || x === -1 || y === 7 || x === 7) {
          const yy = oy + y;
          const xx = ox + x;
          if (yy >= 0 && yy < size && xx >= 0 && xx < size) matrix[yy][xx] = false;
        }
      }
    }
  };
  finder(0, 0);
  finder(size - 7, 0);
  finder(0, size - 7);
  return matrix;
}

export function PassCodeModal() {
  const navigate = useNavigate();
  const { passcodeOpen, setPasscodeOpen, user, role, level, toast } = useApp();
  const [now, setNow] = useState(Date.now());
  /** 手动刷新时递增，参与二维码矩阵种子，点击后立即变化 */
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!passcodeOpen) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    setNow(Date.now());
    return () => window.clearInterval(timer);
  }, [passcodeOpen]);

  const bucket = Math.floor(now / 30000);
  const remain = 30 - (Math.floor(now / 1000) % 30);
  const matrix = useMemo(() => {
    const base = user.studentNo.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
    return buildMatrix(base + bucket * 37 + nonce * 7919);
  }, [user.studentNo, bucket, nonce]);

  if (!passcodeOpen) return null;
  const meta = ROLE_META[role];
  const clock = new Date(now).toLocaleTimeString('zh-CN', { hour12: false });

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center px-5">
      <div className="absolute inset-0 animate-fadeIn bg-ink-900/60 backdrop-blur-sm" onClick={() => setPasscodeOpen(false)} />
      <div className="relative z-10 w-full max-w-[330px] animate-popIn">
        <div className="overflow-hidden rounded-[26px] bg-gradient-to-b from-[#01305e] via-[#004B97] to-[#00A6D6] p-[1px] shadow-float">
          <div className="relative overflow-hidden rounded-[25px] bg-gradient-to-b from-[#023a6f] to-[#00589f] px-4 pb-0 pt-4">
            <HohaiPattern color="#FFFFFF" opacity={0.09} size={54} />
            <img
              src="./brand-watermark-blue.png"
              alt=""
              className="pointer-events-none absolute -bottom-6 -right-8 z-0 w-40 select-none opacity-10"
            />
            <button
              onClick={() => setPasscodeOpen(false)}
              className="absolute right-3 top-3 z-10 rounded-full bg-white/15 p-1.5 text-white active:scale-95"
            >
              <X size={14} />
            </button>

            <div className="relative mb-2 text-center">
              <div className="text-[12.5px] font-black tracking-[0.08em] text-[#FFE3A6]">{PASS_TITLE[role]}</div>
              <div className="mt-0.5 text-[7.5px] tracking-[0.22em] text-white/45">HOHAI CAMPUS PASS · 1915</div>
              <div className="tnum mt-1 text-[18px] font-black tracking-[0.14em] text-white/95">{clock}</div>
            </div>

            <div className="relative flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-white to-[#cfe9f8] text-[15px] font-black text-hohai-700">
                {meta.avatar}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-bold text-white">{user.name}</span>
                  <span className="rounded-full bg-[#FFD98A]/20 px-1.5 py-[1px] text-[9px] font-semibold text-[#FFE3A6]">
                    {level.current.name}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] text-white/65">
                  {role === 'guest' ? (
                    <button
                      onClick={() => {
                        setPasscodeOpen(false);
                        navigate('/profile');
                      }}
                      className="inline-flex items-center gap-0.5 text-[#FFE3A6] underline decoration-dotted underline-offset-2"
                    >
                      游客预览 · 点击前往统一认证
                      <ChevronRight size={10} />
                    </button>
                  ) : (
                    `${user.college} · ${CAMPUS_NAME[user.homeCampusId]}${role === 'student' ? ` · ${user.dormBuilding}` : ''}`
                  )}
                </div>
              </div>
            </div>

            <div className="relative mx-auto mt-3 w-[188px] rounded-2xl bg-white p-3 shadow-lg">
              <div
                className="grid gap-[1.5px]"
                style={{ gridTemplateColumns: 'repeat(21, minmax(0, 1fr))' }}
              >
                {matrix.map((row, y) =>
                  row.map((on, x) => (
                    <span
                      key={`${x}-${y}`}
                      className="aspect-square rounded-[1px]"
                      style={{ background: on ? '#04305c' : 'transparent' }}
                    />
                  )),
                )}
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="rounded-lg bg-white/92 px-2 py-1 text-center shadow-sm ring-1 ring-hohai-100">
                  <div className="text-[13px] font-black leading-none text-hohai-700">1915</div>
                  <div className="text-[6.5px] font-semibold tracking-wider text-hohai-500">HOHAI</div>
                </div>
              </div>
            </div>

            <div className="relative mt-3 flex items-center justify-between text-[9.5px] text-white/70">
              <span className="inline-flex items-center gap-1">
                <ShieldCheck size={11} />
                动态码 {remain}s 后刷新 · 仅限本人
              </span>
              <span className="tnum text-white/85">{role === 'guest' ? 'GUEST' : `NO.${user.studentNo.slice(-6)}`}</span>
            </div>

            <div className="relative mt-3 grid grid-cols-3 gap-1.5 pb-3">
              {[
                { k: role === 'staff' || role === 'teacher' ? '工号' : '学号', v: role === 'guest' ? '未认证' : user.studentNo },
                { k: '身份', v: meta.label },
                { k: '常驻校区', v: CAMPUS_NAME[user.homeCampusId].replace('校区', '') },
              ].map((item) => (
                <div key={item.k} className="rounded-lg bg-white/10 px-1.5 py-1 text-center">
                  <div className="text-[8.5px] text-white/55">{item.k}</div>
                  <div className="mt-0.5 truncate text-[10px] font-semibold text-white/90">{item.v}</div>
                </div>
              ))}
            </div>

            <div className="motto-strip relative -mx-4 flex items-center justify-between px-3 py-1.5 text-[8px] font-medium">
              <span>HOHAI 1915</span>
              <span className="tracking-[0.12em]">艰苦朴素 · 实事求是 · 严格要求 · 勇于探索</span>
              <span>v{APP_VERSION}</span>
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            setNow(Date.now());
            setNonce((n) => n + 1);
            toast('通行码已手动刷新', 'success');
          }}
          className="mx-auto mt-3 flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur active:scale-95"
        >
          <RefreshCw size={12} />
          手动刷新动态码
        </button>

        <button
          onClick={() => {
            setPasscodeOpen(false);
            navigate('/aolan?gate=1');
          }}
          className="mx-auto mt-2 flex items-center gap-1 text-[10px] font-medium text-white/80 active:opacity-70"
        >
          亲友 / 车辆入校报备
          <ChevronRight size={11} />
        </button>
      </div>
    </div>
  );
}
