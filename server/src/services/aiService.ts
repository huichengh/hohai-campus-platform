/**
 * 智谱国内免费云端大模型服务
 * 三层抗限流：1 并发内存串行队列 → 超时重试 → 备用模型降级；输出统一清洗 <think> 与代码围栏。
 */

import OpenAI from 'openai';
import { log } from '../lib/logger';

const DEFAULT_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
const DEFAULT_TEXT_MODEL = 'glm-4-flash';
const DEFAULT_FALLBACK_MODEL = 'glm-4.7-flash';
const DEFAULT_VISION_MODEL = 'glm-4v-flash';

/** 免费模型回退链去重：同一模型只尝试一次 */
function modelChain(list: string[]): string[] {
  return Array.from(new Set(list.filter(Boolean)));
}

/** 1 并发串行队列：免费额度下彻底避免 429，并提供排队上限与断开取消 */
class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private pending = 0;
  private readonly max: number;

  constructor(max: number) {
    this.max = max;
  }

  run<T>(task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const fail = (code: string, message: string): Promise<T> =>
      Promise.reject(Object.assign(new Error(message), { code }));
    if (this.pending >= this.max) return fail('QUEUE_FULL', 'AI_QUEUE_FULL');
    if (signal?.aborted) return fail('ABORTED', 'AI_ABORTED');
    this.pending += 1;
    const exec = this.tail.then(
      () => {
        if (signal?.aborted) {
          const err = Object.assign(new Error('AI_ABORTED'), { code: 'ABORTED' });
          throw err;
        }
        return task();
      },
      () => task(),
    );
    this.tail = exec.catch(() => undefined).then(() => {
      this.pending -= 1;
    });
    return exec;
  }

  size(): number {
    return this.pending;
  }
}

const queue = new SerialQueue(15);

export function queueSize(): number {
  return queue.size();
}

function config() {
  return {
    apiKey: process.env.AI_API_KEY ?? '',
    baseURL: process.env.AI_BASE_URL || DEFAULT_BASE_URL,
    textModel: process.env.AI_TEXT_MODEL || DEFAULT_TEXT_MODEL,
    fallbackModel: process.env.AI_FALLBACK_TEXT_MODEL || DEFAULT_FALLBACK_MODEL,
    visionModel: process.env.AI_VISION_MODEL || DEFAULT_VISION_MODEL,
  };
}

export function aiStatus() {
  const c = config();
  return {
    configured: Boolean(c.apiKey),
    baseURL: c.baseURL,
    textModel: c.textModel,
    fallbackModel: c.fallbackModel,
    visionModel: c.visionModel,
    queue: queue.size(),
  };
}

/** 清洗思维链与 JSON 代码围栏 */
export function sanitizeAiText(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json\s*([\s\S]*?)```/gi, '$1')
    .replace(/```/g, '')
    .trim();
}

/** 稳健解析模型返回的 JSON，失败时返回兜底值 */
export function parseAIJson<T>(raw: string, fallback: T): T {
  const text = sanitizeAiText(raw);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1)) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimited(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /429|rate limit|too many requests|quota/i.test(message);
}

export interface ChatOutcome {
  text: string;
  model: string;
  fallback: boolean;
  attempts: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatInput {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  /** 最近 10 轮对话历史（最多 20 条） */
  history?: ChatMessage[];
  signal?: AbortSignal;
}

export async function chatAI(input: ChatInput): Promise<ChatOutcome> {
  const c = config();
  if (!c.apiKey) throw new Error('AI_API_KEY 未配置');
  if (input.prompt.length > 3000) throw new Error('prompt 过长');
  if ((input.system ?? '').length > 1500) throw new Error('system 过长');
  const history = (input.history ?? [])
    .filter((m) => m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1000) }));

  return queue.run(async () => {
    const client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, timeout: 11000, maxRetries: 0 });
    // 优先使用环境变量配置的模型，未配置时默认 glm-4-flash
    const models = modelChain([c.textModel, c.fallbackModel, 'glm-4-flash', 'glm-4.7-flash', 'glm-z1-flash']);
    let attempts = 0;
    let lastError = '';

    for (const model of models) {
      for (let i = 0; i < 2; i += 1) {
        if (input.signal?.aborted) throw Object.assign(new Error('AI_ABORTED'), { code: 'ABORTED' });
        attempts += 1;
        try {
          const res = await client.chat.completions.create(
            {
              model,
              messages: [
                ...(input.system ? [{ role: 'system' as const, content: input.system }] : []),
                ...history,
                { role: 'user' as const, content: input.prompt },
              ],
              temperature: input.temperature ?? 0.65,
              max_tokens: input.maxTokens ?? 1200,
            },
            { signal: input.signal },
          );
          const message = res.choices[0]?.message as
            | { content?: string | null; reasoning_content?: string }
            | undefined;
          const text = sanitizeAiText(message?.content ?? '');
          // 推理模型耗尽 token 只返回 reasoning_content 时跳过，换下一个模型
          if (!text) throw new Error(message?.reasoning_content ? 'reasoning-only completion' : 'empty completion');
          log('info', 'ai', `模型 ${model} 调用成功`, { attempts });
          return { text, model, fallback: model !== c.textModel, attempts };
        } catch (err) {
          /* 主动取消：立即终止，禁止继续等待重试或换模型 */
          if (input.signal?.aborted) throw Object.assign(new Error('AI_ABORTED'), { code: 'ABORTED' });
          lastError = err instanceof Error ? err.message : String(err);
          log('warn', 'ai', `模型 ${model} 第 ${i + 1} 次失败：${lastError}`);
          await sleep(isRateLimited(err) ? 1200 * (i + 1) : 400 * (i + 1));
        }
      }
    }
    throw new Error(`AI 全部模型调用失败：${lastError}`);
  }, input.signal);
}

export interface VisionOutcome {
  text: string;
  model: string;
  attempts: number;
}

/** 看图：支持压缩后的 Base64 data URL，进入同一串行队列 */
export async function visionAI(prompt: string, imageDataUrl: string, signal?: AbortSignal): Promise<VisionOutcome> {
  const c = config();
  if (!c.apiKey) throw new Error('AI_API_KEY 未配置');
  const url = imageDataUrl.startsWith('data:') ? imageDataUrl : `data:image/jpeg;base64,${imageDataUrl}`;

  return queue.run(async () => {
    const client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, timeout: 11000, maxRetries: 0 });
    const models = modelChain([c.visionModel, 'glm-4.6v-flash', 'glm-4v-flash']);
    let attempts = 0;
    let lastError = '';
    for (const model of models) {
      for (let i = 0; i < 2; i += 1) {
        if (signal?.aborted) throw Object.assign(new Error('AI_ABORTED'), { code: 'ABORTED' });
        attempts += 1;
        try {
          const res = await client.chat.completions.create(
            {
              model,
              messages: [
                {
                  role: 'user',
                  content: [
                    { type: 'text', text: prompt },
                    { type: 'image_url', image_url: { url } },
                  ],
                },
              ],
              temperature: 0.2,
              max_tokens: 500,
            },
            { signal },
          );
          const text = sanitizeAiText(res.choices[0]?.message?.content ?? '');
          if (!text) throw new Error('empty vision completion');
          return { text, model, attempts };
        } catch (err) {
          /* 主动取消：立即终止，禁止继续等待重试或换模型 */
          if (signal?.aborted) throw Object.assign(new Error('AI_ABORTED'), { code: 'ABORTED' });
          lastError = err instanceof Error ? err.message : String(err);
          log('warn', 'ai', `视觉模型 ${model} 第 ${i + 1} 次失败：${lastError}`);
          await sleep(isRateLimited(err) ? 1200 * (i + 1) : 400 * (i + 1));
        }
      }
    }
    throw new Error(`视觉模型调用失败：${lastError}`);
  }, signal);
}
