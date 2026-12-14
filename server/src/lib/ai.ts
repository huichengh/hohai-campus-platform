import OpenAI from 'openai';
import { log } from './logger';

/** 1 并发串行队列：彻底避免免费额度 429 */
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

export function sanitizeAiText(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json\s*([\s\S]*?)```/gi, '$1')
    .replace(/```/g, '')
    .trim();
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface ChatOutcome {
  text: string;
  model: string;
  fallback: boolean;
  attempts: number;
}

export async function chatWithAI(prompt: string, system?: string): Promise<ChatOutcome> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) throw new Error('AI_API_KEY 未配置');
  const baseURL = process.env.AI_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4';
  const primary = process.env.AI_TEXT_MODEL || 'glm-4.7-flash';
  const fallback = process.env.AI_FALLBACK_TEXT_MODEL || 'glm-z1-flash';

  return queue.run(async () => {
    const client = new OpenAI({ apiKey, baseURL, timeout: 25000, maxRetries: 0 });
    const models = [primary, fallback];
    let attempts = 0;
    let lastError = '';

    for (const model of models) {
      for (let i = 0; i < 2; i += 1) {
        attempts += 1;
        try {
          const res = await client.chat.completions.create({
            model,
            messages: [
              ...(system ? [{ role: 'system' as const, content: system }] : []),
              { role: 'user' as const, content: prompt },
            ],
            temperature: 0.6,
            max_tokens: 700,
          });
          const text = sanitizeAiText(res.choices[0]?.message?.content ?? '');
          if (!text) throw new Error('empty completion');
          log('info', 'ai', `模型 ${model} 调用成功`, { attempts });
          return { text, model, fallback: model !== primary, attempts };
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
          log('warn', 'ai', `模型 ${model} 第 ${i + 1} 次失败：${lastError}`);
          await sleep(400 * (i + 1));
        }
      }
    }
    throw new Error(`AI 全部模型调用失败：${lastError}`);
  });
}
