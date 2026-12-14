/**
 * 智谱国内免费云端大模型服务
 * 三层抗限流：1 并发内存串行队列 → 超时重试 → 备用模型降级；输出统一清洗 <think> 与代码围栏。
 */

import OpenAI from 'openai';
import { log } from '../lib/logger';

const DEFAULT_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
const DEFAULT_TEXT_MODEL = 'glm-4.7-flash';
const DEFAULT_FALLBACK_MODEL = 'glm-z1-flash';
const DEFAULT_VISION_MODEL = 'glm-4.6v-flash';

/** 1 并发串行队列：免费额度下彻底避免 429 */
class SerialQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private pending = 0;

  run<T>(task: () => Promise<T>): Promise<T> {
    this.pending += 1;
    const exec = this.tail.then(task, task);
    this.tail = exec.catch(() => undefined).then(() => {
      this.pending -= 1;
    });
    return exec;
  }

  size(): number {
    return this.pending;
  }
}

const queue = new SerialQueue();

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

export interface ChatInput {
  prompt: string;
  system?: string;
  temperature?: number;
  maxTokens?: number;
}

export async function chatAI(input: ChatInput): Promise<ChatOutcome> {
  const c = config();
  if (!c.apiKey) throw new Error('AI_API_KEY 未配置');

  return queue.run(async () => {
    const client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, timeout: 25000, maxRetries: 0 });
    const models = [c.textModel, c.fallbackModel];
    let attempts = 0;
    let lastError = '';

    for (const model of models) {
      for (let i = 0; i < 2; i += 1) {
        attempts += 1;
        try {
          const res = await client.chat.completions.create({
            model,
            messages: [
              ...(input.system ? [{ role: 'system' as const, content: input.system }] : []),
              { role: 'user' as const, content: input.prompt },
            ],
            temperature: input.temperature ?? 0.6,
            max_tokens: input.maxTokens ?? 700,
          });
          const text = sanitizeAiText(res.choices[0]?.message?.content ?? '');
          if (!text) throw new Error('empty completion');
          log('info', 'ai', `模型 ${model} 调用成功`, { attempts });
          return { text, model, fallback: model !== c.textModel, attempts };
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
          log('warn', 'ai', `模型 ${model} 第 ${i + 1} 次失败：${lastError}`);
          await sleep(isRateLimited(err) ? 1200 * (i + 1) : 400 * (i + 1));
        }
      }
    }
    throw new Error(`AI 全部模型调用失败：${lastError}`);
  });
}

export interface VisionOutcome {
  text: string;
  model: string;
  attempts: number;
}

/** 看图：支持压缩后的 Base64 data URL，进入同一串行队列 */
export async function visionAI(prompt: string, imageDataUrl: string): Promise<VisionOutcome> {
  const c = config();
  if (!c.apiKey) throw new Error('AI_API_KEY 未配置');
  const url = imageDataUrl.startsWith('data:') ? imageDataUrl : `data:image/jpeg;base64,${imageDataUrl}`;

  return queue.run(async () => {
    const client = new OpenAI({ apiKey: c.apiKey, baseURL: c.baseURL, timeout: 30000, maxRetries: 0 });
    let attempts = 0;
    let lastError = '';
    for (let i = 0; i < 2; i += 1) {
      attempts += 1;
      try {
        const res = await client.chat.completions.create({
          model: c.visionModel,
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
        });
        const text = sanitizeAiText(res.choices[0]?.message?.content ?? '');
        if (!text) throw new Error('empty vision completion');
        return { text, model: c.visionModel, attempts };
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        log('warn', 'ai', `视觉模型第 ${i + 1} 次失败：${lastError}`);
        await sleep(isRateLimited(err) ? 1200 * (i + 1) : 400 * (i + 1));
      }
    }
    throw new Error(`视觉模型调用失败：${lastError}`);
  });
}
