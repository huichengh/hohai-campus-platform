import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Sparkles, Wand2 } from 'lucide-react';
import { PrimaryButton, Sheet } from './ui';
import { evaluateMockInterview, fetchMockInterviewQuestions, mockInterviewQuestions, type MockEvaluation, type MockQuestion } from '../services/aiClient';
import { saveMockInterview } from '../services/dataService';
import { useApp } from '../store/AppProvider';
import type { CareerItem } from '../shared/types';
import { cn } from '../shared/utils';

interface Props {
  item: CareerItem | null;
  onClose: () => void;
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

/** 河海校招 · AI 3 题快问快答模拟面试 */
export function MockInterview({ item, onClose, toast }: Props) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(['', '', '']);
  const [evaluating, setEvaluating] = useState(false);
  const [result, setResult] = useState<MockEvaluation | null>(null);
  const [cloudQuestions, setCloudQuestions] = useState<MockQuestion[] | null>(null);
  const { bump } = useApp();

  const stepRef = useRef(0);
  const answersRef = useRef<string[]>(['', '', '']);
  useEffect(() => {
    stepRef.current = step;
    answersRef.current = answers;
  }, [step, answers]);

  const localQuestions = useMemo(
    () => (item ? mockInterviewQuestions(item.company, item.industry) : []),
    [item],
  );
  const questions = cloudQuestions ?? localQuestions;

  useEffect(() => {
    setStep(0);
    setAnswers(['', '', '']);
    setResult(null);
    setEvaluating(false);
    setCloudQuestions(null);
    if (!item) return;
    let cancelled = false;
    void fetchMockInterviewQuestions(item.company, item.title, item.industry)
      .then((res) => {
        if (cancelled || res.source === 'local') return;
        // 仅在用户尚未开始作答时替换题目，避免覆盖已输入的回答内容
        if (stepRef.current !== 0 || answersRef.current.some((a) => a.trim())) return;
        setCloudQuestions(res.questions);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [item]);

  const current = questions[step];
  const isLast = step === questions.length - 1;

  const next = async () => {
    if (!answers[step].trim()) {
      toast('先写一句你的回答，再进入下一题', 'info');
      return;
    }
    if (!isLast) {
      setStep((s) => s + 1);
      return;
    }
    if (!item) return;
    setEvaluating(true);
    try {
      const evaluation = await evaluateMockInterview({
        company: item.company,
        title: item.title,
        industry: item.industry,
        qa: questions.map((q, i) => ({ q: q.q, a: answers[i] })),
      });
      setResult(evaluation);
      saveMockInterview({
        company: item.company,
        title: item.title,
        industry: item.industry,
        score: evaluation.match,
        highlight: evaluation.highlight,
        advice: evaluation.advice,
      });
      bump();
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <Sheet open={Boolean(item)} onClose={onClose} title={item ? `AI 模拟面 · ${item.company}` : ''}>
      {!result ? (
        <>
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-1">
              {questions.map((_, i) => (
                <span
                  key={i}
                  className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-hohai-600' : 'bg-hohai-100')}
                />
              ))}
            </div>
            <span className="shrink-0 text-[9px] text-ink-400">
              {step + 1}/{questions.length} 题
            </span>
          </div>

          <div className="mt-2 rounded-xl bg-hohai-50 px-3 py-2.5">
            <div className="flex items-center gap-1 text-[9px] font-semibold text-hohai-600">
              <Sparkles size={10} />
              {item?.industry} · 高频面试题
            </div>
            <p className="mt-1 text-[12px] font-semibold leading-relaxed text-ink-800">{current?.q}</p>
          </div>

          <div className="mt-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[10px] font-semibold text-ink-600">你的回答</span>
              <button
                onClick={() => {
                  const copy = [...answers];
                  copy[step] = current?.reference ?? '';
                  setAnswers(copy);
                }}
                className="flex items-center gap-1 rounded-full bg-[#FFF7E6] px-2 py-[3px] text-[9px] font-semibold text-[#92600A] active:scale-95"
              >
                <Wand2 size={10} />
                一键填入参考回答
              </button>
            </div>
            <textarea
              rows={4}
              value={answers[step]}
              onChange={(e) => {
                const copy = [...answers];
                copy[step] = e.target.value;
                setAnswers(copy);
              }}
              placeholder="用 2-3 句话说清背景、你的动作和结果"
              className="w-full resize-none rounded-xl border border-hohai-100 bg-white px-3 py-2 text-[11.5px] leading-relaxed text-ink-700 outline-none focus:border-hohai-300"
            />
          </div>

          <PrimaryButton
            className="mt-2 w-full"
            disabled={evaluating}
            onClick={() => {
              void next();
            }}
            icon={isLast ? <Sparkles size={13} /> : <ArrowRight size={13} />}
          >
            {evaluating ? 'AI 面试官正在点评…' : isLast ? '提交并生成评估卡' : '下一题'}
          </PrimaryButton>
          <p className="mt-1.5 text-center text-[8.5px] text-ink-300">回答仅用于本次模拟面试评估</p>
        </>
      ) : (
        <>
          <div className="rounded-2xl bg-gradient-to-br from-hohai-700 to-[#0A6CA8] px-4 py-3 text-white">
            <div className="text-[9.5px] text-white/75">岗位匹配度</div>
            <div className="mt-1 flex items-end gap-1">
              <span className="tnum text-[34px] font-black leading-none">{result.match}</span>
              <span className="pb-1 text-[12px] font-bold text-white/80">%</span>
              <span className="ml-auto rounded-full bg-white/18 px-2 py-[3px] text-[8.5px]">AI 点评</span>
            </div>
          </div>
          <div className="mt-2 space-y-1.5">
            <div className="rounded-xl bg-[#ECFDF5] px-3 py-2">
              <div className="text-[9px] font-semibold text-[#0E6B4F]">回答亮点</div>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-700">{result.highlight}</p>
            </div>
            <div className="rounded-xl bg-[#FFF7E6] px-3 py-2">
              <div className="text-[9px] font-semibold text-[#92600A]">改进建议</div>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-ink-700">{result.advice}</p>
            </div>
          </div>
          <div className="mt-2 flex gap-2">
            <PrimaryButton
              variant="soft"
              className="flex-1"
              onClick={() => {
                setResult(null);
                setStep(0);
                setAnswers(['', '', '']);
              }}
            >
              再练一次
            </PrimaryButton>
            <PrimaryButton className="flex-1" onClick={onClose}>
              完成
            </PrimaryButton>
          </div>
        </>
      )}
    </Sheet>
  );
}
