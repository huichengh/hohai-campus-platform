import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, FileText, GraduationCap, HeartPulse, Layers, Lock, Scale, Wallet } from 'lucide-react';
import { BackHeader, Card, EmptyState, PrimaryButton, ProgressBar, SectionHeader } from '../components/ui';
import { useApp } from '../store/AppProvider';
import { cn } from '../shared/utils';
import { getExtracurricular, gpaOf, listGrades } from '../services/dataService';

function scoreColor(score: number): string {
  if (score >= 90) return '#10B981';
  if (score >= 60) return '#0B84C0';
  return '#F43F5E';
}

export function Grades() {
  const navigate = useNavigate();
  const { rev, role } = useApp();
  const grades = useMemo(() => listGrades(), [rev]);
  const extra = useMemo(() => getExtracurricular(), [rev]);
  const [term, setTerm] = useState('all');

  /* 成绩与素拓仅对学生本人开放：游客 / 教师 / 后勤展示温和身份提示卡 */
  if (role !== 'student') {
    const meta =
      role === 'teacher'
        ? {
            title: '教师端不展示学生个人成绩',
            desc: '为保护学生隐私，成绩、GPA、素拓与体测数据仅学生本人可见。可前往教师工作台查看课程认领与匿名建议。',
            cta: '前往教师工作台',
            route: '/academics',
          }
        : role === 'staff'
          ? {
              title: '后勤端不展示学生个人成绩',
              desc: '成绩与素拓属于学生隐私数据，后勤服务端不可查看。可前往后勤工作台处理宿舍、食堂与报修事务。',
              cta: '前往后勤工作台',
              route: '/staff',
            }
          : {
              title: '登录后查看本人成绩',
              desc: '当前为游客浏览态，成绩、GPA、素拓与体测数据仅本人登录后可见。完成统一认证即可查看。',
              cta: '去「我的」登录',
              route: '/profile',
            };
    return (
      <div className="pb-6">
        <BackHeader title="成绩查询" subtitle="学分绩点 · 学期筛选" onBack={() => navigate(-1)} />
        <div className="px-3 pt-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 text-[13px] font-bold text-ink-900">
              <Lock size={16} className="text-hohai-600" />
              {meta.title}
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-ink-500">{meta.desc}</p>
            <button
              onClick={() => navigate(meta.route)}
              className="mt-3 w-full rounded-xl hohai-gradient py-2 text-[11px] font-semibold text-white active:scale-[0.99]"
            >
              {meta.cta}
            </button>
          </Card>
        </div>
      </div>
    );
  }

  const terms = Array.from(new Set(grades.map((g) => g.term)));
  const filtered = term === 'all' ? grades : grades.filter((g) => g.term === term);
  const termCredits = filtered.reduce((sum, g) => sum + g.credit, 0);
  const termStat = gpaOf(filtered);

  return (
    <div className="pb-6">
      <BackHeader title="成绩查询" subtitle="学分绩点 · 学期筛选" onBack={() => navigate(-1)} />

      <div className="px-3 pt-2">
        <div className="grid grid-cols-3 gap-2">
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <GraduationCap size={10} />
              GPA（4.0）
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-hohai-700">{termStat.gpa.toFixed(2)}</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <Wallet size={10} />
              已修学分
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-hohai-500">{termStat.credits}</div>
          </Card>
          <Card className="px-2 py-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[9px] text-ink-400">
              <Scale size={10} />
              加权成绩 · 百分制
            </div>
            <div className="tnum mt-1 text-[22px] font-black leading-none text-[#B45309]">{termStat.weighted.toFixed(2)}</div>
          </Card>
        </div>

        <Card className="mt-2.5 p-2.5">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-hohai-50/70 px-2 py-1.5">
              <div className="flex items-center gap-1 text-[9px] text-ink-400">
                <Layers size={10} />
                第二课堂素拓
              </div>
              <div className="tnum mt-0.5 leading-none">
                <span className="text-[15px] font-black text-hohai-700">{extra.credits.toFixed(1)}</span>
                <span className="ml-0.5 text-[9px] font-semibold text-ink-400">/ {extra.target.toFixed(1)} 分</span>
              </div>
              <ProgressBar value={(extra.credits / extra.target) * 100} height={4} className="mt-1" />
              <div className="mt-1 text-[8px] leading-snug text-ink-400">
                基础 {extra.base} + 社团 {extra.clubCount} 次 + 攻略 {extra.guideCount} 篇
                {extra.credits >= extra.target ? ' · 已达标' : ` · 还差 ${(extra.target - extra.credits).toFixed(1)} 分`}
              </div>
            </div>
            <div className="rounded-xl bg-[#ECFDF5] px-2 py-1.5">
              <div className="flex items-center gap-1 text-[9px] text-ink-400">
                <HeartPulse size={10} />
                体质健康测试
              </div>
              <div className="mt-0.5 flex items-baseline gap-1 leading-none">
                <span className="tnum text-[15px] font-black text-[#0E9F6E]">{extra.fitness.score}</span>
                <span className="text-[9px] font-semibold text-[#0E9F6E]">{extra.fitness.level}</span>
              </div>
              <div className="mt-1 text-[8px] text-ink-400">{extra.fitness.term}</div>
              <div className="mt-0.5 inline-flex items-center gap-0.5 rounded-full bg-white px-1.5 py-[2px] text-[8px] font-semibold text-[#0E9F6E]">
                <BadgeCheck size={9} />
                {extra.fitness.passed ? '已达标' : '待补测'}
              </div>
            </div>
          </div>
          <div className="mt-1.5 text-[8px] text-ink-300">素拓学分随广场社团签到、课程通关攻略实时累加</div>
        </Card>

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

        <PrimaryButton
          className="mt-3 w-full"
          icon={<FileText size={13} />}
          onClick={() => navigate('/aolan?service=transcript')}
        >
          前往奥蓝门户导出成绩单 PDF
        </PrimaryButton>
        <p className="mt-1.5 text-center text-[8.5px] text-ink-300">
          本校支持在奥蓝门户直接生成并导出电子签章成绩单 PDF
        </p>
      </div>
    </div>
  );
}
