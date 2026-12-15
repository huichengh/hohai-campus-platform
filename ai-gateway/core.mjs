/**
 * 河海 Howave 免费 AI 网关核心：零依赖，供 Node / Vercel / Cloudflare Workers 复用。
 * 密钥只从服务端环境变量 AI_API_KEY 读取，绝不下发给浏览器。
 */

export const TEXT_MODELS = ['glm-4-flash', 'glm-4.7-flash', 'glm-z1-flash'];
export const VISION_MODELS = ['glm-4v-flash', 'glm-4.6v-flash'];
export const MAX_QUEUE = 12;

/** 1 并发串行队列：超过排队上限快速失败，支持客户端断开后跳过未执行任务 */
class SerialQueue {
  constructor(max) {
    this.max = max;
    this.tail = Promise.resolve();
    this.pending = 0;
  }

  run(task, signal) {
    const fail = (code, message) => {
      const err = new Error(message);
      err.code = code;
      return Promise.reject(err);
    };
    if (this.pending >= this.max) return fail('QUEUE_FULL', 'AI_QUEUE_FULL');
    if (signal?.aborted) return fail('ABORTED', 'AI_ABORTED');
    this.pending += 1;
    const exec = this.tail.then(
      () => {
        if (signal?.aborted) {
          const err = new Error('AI_ABORTED');
          err.code = 'ABORTED';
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
}

const queue = new SerialQueue(MAX_QUEUE);

export function queueSize() {
  return queue.pending;
}

let runtimeEnv = typeof process !== 'undefined' ? process.env : {};

/** Worker 环境可注入 env（Cloudflare / Vercel 运行时） */
export function configure(env) {
  runtimeEnv = env || {};
}

export function apiKey() {
  return runtimeEnv.AI_API_KEY || '';
}

export function baseUrl() {
  return runtimeEnv.AI_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4';
}

export function sanitize(raw) {
  return String(raw || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json\s*([\s\S]*?)```/gi, '$1')
    .replace(/```/g, '')
    .trim();
}

export function extractJson(raw, fallback) {
  const text = sanitize(raw);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return fallback;
    }
  }
  return fallback;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROMPT_LIMIT = 3000;
const SYSTEM_LIMIT = 1500;
const HISTORY_ITEM_LIMIT = 1000;

/** 参数越界：带 status=400，网关据此区分参数错误与上游故障 */
function invalidParam(message) {
  const err = new Error(message);
  err.status = 400;
  err.code = 'INVALID_PARAM';
  return err;
}

function abortError() {
  const err = new Error('AI_ABORTED');
  err.code = 'ABORTED';
  return err;
}

async function complete(models, body, timeoutMs = 12000, signal) {
  const key = apiKey();
  if (!key) throw new Error('AI_API_KEY missing');
  let lastError = '';
  for (const model of models) {
    for (let i = 0; i < 2; i += 1) {
      if (signal?.aborted) {
        const err = new Error('AI_ABORTED');
        err.code = 'ABORTED';
        throw err;
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      const onAbort = () => ctrl.abort();
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const res = await fetch(`${baseUrl()}/chat/completions`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, model }),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error(`AI ${res.status}`);
        const json = await res.json();
        const message = json.choices?.[0]?.message ?? {};
        const text = sanitize(message.content ?? '');
        // 推理模型耗尽 token 只返回 reasoning_content 时跳过，换下一个模型
        if (!text) throw new Error(message.reasoning_content ? 'reasoning-only completion' : 'empty completion');
        return { text, model };
      } catch (err) {
        /* 主动取消：立即终止，禁止继续等待或换模型重试 */
        if (signal?.aborted) throw abortError();
        lastError = err instanceof Error ? err.message : String(err);
        if (i === 0) await sleep(/429|rate|quota/i.test(lastError) ? 1200 : 300);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
    }
  }
  throw new Error(lastError || 'AI failed');
}

export async function handleChat(prompt, system, history = [], signal) {
  const question = String(prompt ?? '');
  const systemText = String(system ?? '');
  if (!question.trim()) throw invalidParam('prompt 不能为空');
  if (question.length > PROMPT_LIMIT) throw invalidParam('prompt 不能超过 3000 字');
  if (systemText.length > SYSTEM_LIMIT) throw invalidParam('system 不能超过 1500 字');
  const memory = (Array.isArray(history) ? history : [])
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .slice(-20)
    .map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content.slice(0, HISTORY_ITEM_LIMIT),
    }));
  const messages = [
    ...(systemText ? [{ role: 'system', content: systemText }] : []),
    ...memory,
    { role: 'user', content: question },
  ];
  return queue.run(async () => {
    const { text, model } = await complete(TEXT_MODELS, { messages, temperature: 0.65, max_tokens: 1200 }, 12000, signal);
    return { text, model };
  }, signal);
}

export async function handleVision(prompt, image, signal) {
  const url = image?.startsWith('data:') ? image : `data:image/jpeg;base64,${image}`;
  return queue.run(async () => {
    const { text, model } = await complete(
      VISION_MODELS,
      {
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
      12000,
      signal,
    );
    return { text, model };
  }, signal);
}

const Q_PROMPT = (company, title, industry) =>
  `你是河海大学校招面试官。请为「${company}」的「${title}」岗位（行业：${industry}）出 3 道高频面试真题，并给出每题 40 字内的参考回答。严格输出 JSON：{"questions":[{"q":"题目","reference":"参考回答"}]}，不要输出其他内容。`;

const E_PROMPT = (company, title, industry, qa) =>
  `你是河海大学校招面试官。岗位：${company} · ${title}（${industry}）。候选人 3 题回答如下：\n${(qa || [])
    .map((item, i) => `${i + 1}. ${item.q}\n回答：${item.a || '（未回答）'}`)
    .join('\n')}\n请严格输出 JSON：{"match":0-100,"highlight":"一条回答亮点(30字内)","advice":"一条针对性改进建议(40字内)"}，不要输出其他内容。`;

export async function handleMock(action, data, signal) {
  if (action === 'questions') {
    const { text } = await handleChat(Q_PROMPT(data.company, data.title, data.industry), '', [], signal);
    const parsed = extractJson(text, {});
    return { questions: Array.isArray(parsed.questions) ? parsed.questions.slice(0, 3) : [] };
  }
  const { text } = await handleChat(E_PROMPT(data.company, data.title, data.industry, data.qa), '', [], signal);
  return { evaluation: extractJson(text, {}) };
}
