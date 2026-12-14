import { Router } from 'express';
import { aiStatus, chatAI, parseAIJson, visionAI } from '../services/aiService';
import { log } from '../lib/logger';

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

/** AI 路由：/api/ai/chat、/api/ai/vision、/api/ai/status */
export function createAiRouter(): Router {
  const router = Router();

  router.get('/status', (_req, res) => {
    res.json({ ok: true, ...aiStatus() });
  });

  router.post('/chat', async (req, res) => {
    const body = (req.body ?? {}) as { prompt?: unknown; system?: unknown };
    const prompt = str(body.prompt);
    const system = str(body.system) || undefined;
    if (!prompt.trim()) {
      res.status(400).json({ ok: false, error: 'prompt 不能为空' });
      return;
    }
    if (!aiStatus().configured) {
      res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请前端使用本地引擎', fallback: 'local' });
      return;
    }
    try {
      const result = await chatAI({ prompt, system });
      res.json({ ok: true, text: result.text, model: result.model, fallback: result.fallback, attempts: result.attempts });
    } catch (err) {
      log('error', 'ai', 'AI 调用最终失败', String(err));
      res.status(502).json({ ok: false, error: 'AI 服务暂不可用，请回退本地引擎', fallback: 'local' });
    }
  });

  router.post('/vision', async (req, res) => {
    const body = (req.body ?? {}) as { prompt?: unknown; image?: unknown };
    const prompt = str(body.prompt);
    const image = str(body.image);
    if (!prompt.trim() || !image.trim()) {
      res.status(400).json({ ok: false, error: 'prompt 与 image 均不能为空' });
      return;
    }
    if (!aiStatus().configured) {
      res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请前端使用本地识别', fallback: 'local' });
      return;
    }
    try {
      const result = await visionAI(prompt, image);
      res.json({ ok: true, text: result.text, model: result.model, json: parseAIJson<Record<string, unknown>>(result.text, {}) });
    } catch (err) {
      log('error', 'ai', '视觉模型调用最终失败', String(err));
      res.status(502).json({ ok: false, error: '视觉服务暂不可用，请回退本地识别', fallback: 'local' });
    }
  });

  /** 校招 AI 3 题模拟面试：action=questions 出题；action=evaluate 生成评估卡 */
  router.post('/mock-interview', async (req, res) => {
    const body = (req.body ?? {}) as {
      action?: unknown;
      company?: unknown;
      title?: unknown;
      industry?: unknown;
      qa?: unknown;
    };
    if (!aiStatus().configured) {
      res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请使用本地面试引擎', fallback: 'local' });
      return;
    }
    try {
      if (str(body.action) === 'questions') {
        const prompt = `你是河海大学校招面试官。请为「${str(body.company, '校园招聘企业')}」的「${str(body.title, '校招岗位')}」岗位（行业：${str(body.industry, '水利央国企')}）出 3 道高频面试真题，并给出每题 40 字内的参考回答。严格输出 JSON：{"questions":[{"q":"题目","reference":"参考回答"}]}，不要输出其他内容。`;
        const result = await chatAI({ prompt, temperature: 0.5, maxTokens: 600 });
        res.json({ ok: true, questions: parseAIJson<{ questions?: unknown[] }>(result.text, { questions: [] }).questions ?? [] });
        return;
      }
      const qa = Array.isArray(body.qa)
        ? (body.qa as { q?: unknown; a?: unknown }[]).map((item) => ({ q: str(item.q), a: str(item.a) }))
        : [];
      if (!qa.length) {
        res.status(400).json({ ok: false, error: 'qa 不能为空' });
        return;
      }
      const prompt = `你是河海大学校招面试官。岗位：${str(body.company)} · ${str(body.title)}（${str(body.industry)}）。候选人回答：
${qa.map((item, i) => `${i + 1}. ${item.q}\n回答：${item.a || '（未回答）'}`).join('\n')}
请严格输出 JSON：{"match":0-100,"highlight":"一条回答亮点(30字内)","advice":"一条针对性改进建议(40字内)"}，不要输出其他内容。`;
      const result = await chatAI({ prompt, temperature: 0.3, maxTokens: 300 });
      const fallback = { match: 70, highlight: '表达完整，能结合专业背景作答', advice: '补充可量化的项目结果会更有说服力' };
      const evaluation = parseAIJson<typeof fallback>(result.text, fallback);
      res.json({ ok: true, evaluation: { ...fallback, ...evaluation } });
    } catch (err) {
      log('error', 'ai', '模拟面试调用失败', String(err));
      res.status(502).json({ ok: false, error: '模拟面试暂不可用，请回退本地引擎', fallback: 'local' });
    }
  });

  return router;
}
