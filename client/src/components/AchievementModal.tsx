import { useState } from 'react';
import { Sparkles, Trophy } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { pickRandomHohaiQuote } from '../shared/version';
import { Modal } from './ui';

export function AchievementModal() {
  const { achievement, closeAchievement } = useApp();
  const [quote] = useState(() => pickRandomHohaiQuote());
  if (!achievement) return null;
  return (
    <Modal open onClose={closeAchievement}>
      <div className="relative overflow-hidden bg-gradient-to-b from-[#FFF8E6] via-white to-white px-5 pb-5 pt-7 text-center">
        <div className="pointer-events-none absolute -left-6 -top-6 h-24 w-24 rounded-full bg-[#FFE3A6]/40 blur-2xl" />
        <div className="pointer-events-none absolute -right-4 top-10 h-16 w-16 rounded-full bg-hohai-200/40 blur-xl" />
        <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#FFD98A] to-[#E9B949] shadow-[0_12px_30px_-14px_rgba(200,162,74,0.9)]">
          <Trophy size={30} className="text-white" />
          <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-danger text-[9px] font-black text-white">
            +{achievement.points}
          </span>
        </div>
        <div className="mt-3 flex items-center justify-center gap-1 text-[10px] font-semibold tracking-widest text-[#B8862F]">
          <Sparkles size={11} />
          成就解锁
        </div>
        <h3 className="mt-1 text-[18px] font-black text-ink-900">{achievement.title}</h3>
        <p className="mx-auto mt-1.5 max-w-[240px] text-[11.5px] leading-relaxed text-ink-500">{achievement.desc}</p>
        <div className="mt-3 rounded-xl bg-[#FFF8E6] px-3 py-2 text-[10.5px] text-[#8A6A1F]">
          {quote} —— 你的每一次众包都在让校园更好
        </div>
        <button
          onClick={closeAchievement}
          className="mt-4 w-full rounded-xl bg-gradient-to-r from-[#C8A24A] to-[#E0C579] py-2.5 text-[13px] font-bold text-white active:scale-[0.99]"
        >
          收下这份荣誉
        </button>
      </div>
    </Modal>
  );
}
