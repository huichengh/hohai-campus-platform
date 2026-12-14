import { useEffect, useRef, useState } from 'react';
import { Bot, Send, Sparkles, User } from 'lucide-react';
import { useApp } from '../store/AppProvider';
import { AI_SUGGESTIONS, askAI } from '../services/aiClient';
import { DailyBriefStrip } from './DailyBrief';
import { cn } from '../shared/utils';
import { logger } from '../services/logger';

interface Message {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  source?: string;
}

export function AiDrawer() {
  const { aiOpen, setAiOpen, user, toast } = useApp();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'm0',
      role: 'assistant',
      text: `你好，${user.name}。我是水之子 AI 副驾驶，已接入三校区实时数据。\n可以问我：今天吃什么、图书馆余座、校巴几点、我的浪花段位。`,
      source: 'on-campus-engine',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  }, [messages, loading, aiOpen]);

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || loading) return;
    setInput('');
    const userMsg: Message = { id: `u_${Date.now()}`, role: 'user', text: q };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await askAI(q);
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', text: res.text, source: res.model },
      ]);
      logger.info('ai', `问答完成（${res.source}）`, { q });
    } catch {
      toast('AI 百事通正在整理答案，请稍后再试', 'info');
    } finally {
      setLoading(false);
    }
  };

  if (!aiOpen) return null;

  return (
    <div className="fixed inset-0 z-[1200] flex items-end justify-center">
      <div className="absolute inset-0 animate-fadeIn bg-ink-900/45 backdrop-blur-[2px]" onClick={() => setAiOpen(false)} />
      <div className="relative z-10 flex h-[82vh] w-full max-w-[420px] animate-slideUp flex-col overflow-hidden rounded-t-3xl bg-white">
        <div className="hohai-gradient flex items-center gap-2 px-4 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/18 text-white">
            <Sparkles size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[14px] font-bold text-white">AI 百事通</div>
            <div className="text-[10px] text-white/70">河海三校区实时数据 · 秉承实事求是校训</div>
          </div>
          <button onClick={() => setAiOpen(false)} className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] text-white">
            收起
          </button>
        </div>

        <div ref={bodyRef} className="flex-1 space-y-3 overflow-y-auto bg-hohai-50/50 px-3 py-3">
          <DailyBriefStrip />
          {messages.map((m) => (
            <div key={m.id} className={cn('flex gap-2', m.role === 'user' ? 'flex-row-reverse' : 'flex-row')}>
              <div
                className={cn(
                  'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                  m.role === 'user' ? 'bg-hohai-700 text-white' : 'bg-gradient-to-br from-[#FFD98A] to-[#FFB74D] text-[#5A3600]',
                )}
              >
                {m.role === 'user' ? <User size={14} /> : <Bot size={14} />}
              </div>
              <div className={cn('max-w-[78%]', m.role === 'user' ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'whitespace-pre-wrap rounded-2xl px-3 py-2 text-[12px] leading-relaxed shadow-sm',
                    m.role === 'user' ? 'rounded-tr-sm bg-hohai-700 text-white' : 'rounded-tl-sm bg-white text-ink-700',
                  )}
                >
                  {m.text}
                </div>
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 px-1 text-[11px] text-ink-400">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <i
                    key={i}
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-hohai-400"
                    style={{ animationDelay: `${i * 120}ms` }}
                  />
                ))}
              </span>
              正在读取校内实时数据…
            </div>
          )}
        </div>

        <div className="border-t border-hohai-50 bg-white px-3 pb-4 pt-2">
          <div className="mb-2 flex gap-1.5 overflow-x-auto hide-scrollbar">
            {AI_SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                className="shrink-0 rounded-full border border-hohai-100 bg-hohai-50 px-2.5 py-1 text-[10px] text-hohai-700 active:scale-95"
              >
                {s}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-hohai-50 px-3 py-1.5">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') send(input);
              }}
              placeholder="问点什么，比如「今晚吃什么不排队」"
              className="min-w-0 flex-1 bg-transparent py-1.5 text-[12px] text-ink-800 placeholder:text-ink-300"
            />
            <button
              onClick={() => send(input)}
              disabled={!input.trim() || loading}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-hohai-700 text-white disabled:opacity-40"
            >
              <Send size={14} />
            </button>
          </div>
          <p className="mt-1.5 text-center text-[9px] text-ink-300">AI 建议仅供参考 · 数据以现场为准 · 不在前端硬编码 Key</p>
        </div>
      </div>
    </div>
  );
}
