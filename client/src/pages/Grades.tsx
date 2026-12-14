import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, GraduationCap, Scale, Wallet } from 'lucide-react';
import { BackHeader, Card, EmptyState, PrimaryButton, SectionHeader } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { cn } from '../shared/utils';
import { gpaOf, listGrades } from '../services/dataService';

function scoreColor(score: number): string {
  if (score >= 90) return '#10B981';
  if (score >= 60) return '#0B84C0';
  return '#F43F5E';
}

export function Grades() {
  const navigate = useNavigate();
  const { rev } = useApp();
  const grades = useMemo(() => listGrades(), [rev]);
  const [term, setTerm] = useState('all');

  const stat = gpaOf(grades);
  const terms = Array.from(new Set(grades.map((g) => g.term)));
  const filtered = term === 'all' ? grades : grades.filter((g) => g.term === term);
  const termCredits = filtered.reduce((sum, g) => sum + g.credit, 0);

  return (
    <div className="pb-6">
      <BackHeader title="成绩查询" subtitle="学分绩点 · 学期筛选" onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        <div className="grid grid-cols-3 gap-2">
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <GraduationCap size={10} />
              GPA
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-hohai-700">{stat.gpa.toFixed(2)}</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <Wallet size={10} />
              已修学分
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-hohai-500">{stat.credits}</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <Scale size={10} />
              加权成绩
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-[#B45309]">{stat.weighted.toFixed(2)}</div>
          </Card>
        </div>

        <div className="mt-3 flex gap-1.5 overflow-x-auto hide-scrollbar">
          {[{ key: 'all', label: `全部 ${grades.length}` }, ...terms.map((t) => ({ key: t, label: t }))].map((item) => (
            <button
              key={item.key}
              onClick={() => setTerm(item.key)}
              className={cn(
                'shrink-0 rounded-full px-3 py-1 text-[10.5px] font-medium active:scale-95',
                term === item.key ? 'bg-hohai-700 text-white' : 'border border-hohai-100 bg-white text-ink-500',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <SectionHeader
          className="mt-3"
          title="课程成绩"
          subtitle={`${filtered.length} 门 · ${termCredits} 学分`}
          icon={<FileText size={13} className="text-hohai-600" />}
        />

        {filtered.length === 0 ? (
          <EmptyState icon={<FileText size={26} />} title="该学期暂无成绩" desc="切换其他学期或等待教务同步" />
        ) : (
          <div className="space-y-2">
            {filtered.map((g) => (
              <Card key={g.id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold text-ink-800">{g.course}</div>
                  <div className="mt-0.5 truncate text-[9px] text-ink-400">
                    {g.type} · {g.credit} 学分 · {g.term}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="tnum text-[17px] font-black leading-none" style={{ color: scoreColor(g.score) }}>
                    {g.score}
                  </div>
                  <div className="mt-0.5 text-[8.5px] text-ink-300">
                    {g.score >= 90 ? '优秀' : g.score >= 60 ? '通过' : '未通过'}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}

        <PrimaryButton className="mt-3 w-full" icon={<FileText size={13} />} onClick={() => navigate('/aolan')}>
          申请成绩单
        </PrimaryButton>
        <p className="mt-1.5 text-center text-[8.5px] text-ink-300">成绩单由教务处出具，奥蓝门户可查看办理进度</p>
      </div>
    </div>
  );
}
