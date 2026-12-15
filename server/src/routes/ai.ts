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
    try {
      const body = (req.body ?? {}) as { prompt?: unknown; system?: unknown; history?: unknown };
      const prompt = str(body.prompt);
      const system = str(body.system).slice(0, 1500) || undefined;
      const history = Array.isArray(body.history)
        ? body.history
            .filter((m) => Boolean(m && typeof m === 'object'))
            .map((raw) => {
              const item = raw as { role?: unknown; content?: unknown };
              return {
                role: item.role === 'assistant' ? ('assistant' as const) : ('user' as const),
                content: str(item.content).slice(0, 1000),
              };
            })
            .filter((m) => m.content.trim())
            .slice(-20)
        : [];
      if (!prompt.trim()) {
        res.status(400).json({ ok: false, error: 'prompt 不能为空' });
        return;
      }
      if (prompt.length > 3000) {
        res.status(400).json({ ok: false, error: 'prompt 不能超过 3000 字' });
        return;
      }
      if (!aiStatus().configured) {
        res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请前端使用本地引擎', fallback: 'local' });
        return;
      }
      const controller = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) controller.abort();
      };
      res.on('close', onClose);
      try {
        const result = await chatAI({ prompt, system, history, signal: controller.signal });
        res.json({ ok: true, text: result.text, model: result.model, fallback: result.fallback, attempts: result.attempts });
      } catch (err) {
        const code = (err as { code?: string } | null)?.code;
        if (code === 'ABORTED') return;
        if (code === 'QUEUE_FULL') {
          res.status(503).json({ ok: false, error: 'AI 服务繁忙，请稍后重试', fallback: 'local' });
          return;
        }
        log('error', 'ai', 'AI 调用最终失败', String(err));
        res.status(502).json({ ok: false, error: 'AI 服务暂不可用，请回退本地引擎', fallback: 'local' });
      } finally {
        res.off('close', onClose);
      }
    } catch (err) {
      log('error', 'ai', '请求体解析失败', String(err));
      res.status(400).json({ ok: false, error: '请求体格式不正确' });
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
    if (prompt.length > 2000) {
      res.status(400).json({ ok: false, error: 'prompt 不能超过 2000 字' });
      return;
    }
    if (image.length > 5_000_000) {
      res.status(400).json({ ok: false, error: '图片数据过大，请压缩后重试' });
      return;
    }
    if (!aiStatus().configured) {
      res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请前端使用本地识别', fallback: 'local' });
      return;
    }
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      const result = await visionAI(prompt, image, controller.signal);
      res.json({ ok: true, text: result.text, model: result.model, json: parseAIJson<Record<string, unknown>>(result.text, {}) });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'ABORTED') return;
      if (code === 'QUEUE_FULL') {
        res.status(503).json({ ok: false, error: 'AI 服务繁忙，请稍后重试', fallback: 'local' });
        return;
      }
      log('error', 'ai', '视觉模型调用最终失败', String(err));
      res.status(502).json({ ok: false, error: '视觉服务暂不可用，请回退本地识别', fallback: 'local' });
    } finally {
      res.off('close', onClose);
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
    const company = str(body.company, '校园招聘企业').slice(0, 60);
    const title = str(body.title, '校招岗位').slice(0, 60);
    const industry = str(body.industry, '水利央国企').slice(0, 60);
    if (!aiStatus().configured) {
      res.status(503).json({ ok: false, error: 'AI_API_KEY 未配置，请使用本地面试引擎', fallback: 'local' });
      return;
    }
    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) controller.abort();
    };
    res.on('close', onClose);
    try {
      if (str(body.action) === 'questions') {
        const prompt = `你是河海大学校招面试官。请为「${company}」的「${title}」岗位（行业：${industry}）出 3 道高频面试真题，并给出每题 40 字内的参考回答。严格输出 JSON：{"questions":[{"q":"题目","reference":"参考回答"}]}，不要输出其他内容。`;
        const result = await chatAI({ prompt, temperature: 0.5, maxTokens: 600, signal: controller.signal });
        res.json({ ok: true, questions: parseAIJson<{ questions?: unknown[] }>(result.text, { questions: [] }).questions ?? [] });
        return;
      }
      const qa = Array.isArray(body.qa)
        ? (body.qa as { q?: unknown; a?: unknown }[])
            .slice(0, 3)
            .map((item) => ({ q: str(item.q).slice(0, 500), a: str(item.a).slice(0, 500) }))
        : [];
      if (!qa.length) {
        res.status(400).json({ ok: false, error: 'qa 不能为空' });
        return;
      }
      const prompt = `你是河海大学校招面试官。岗位：${company} · ${title}（${industry}）。候选人回答：
${qa.map((item, i) => `${i + 1}. ${item.q}\n回答：${item.a || '（未回答）'}`).join('\n')}
请严格输出 JSON：{"match":0-100,"highlight":"一条回答亮点(30字内)","advice":"一条针对性改进建议(40字内)"}，不要输出其他内容。`;
      const result = await chatAI({ prompt, temperature: 0.3, maxTokens: 300, signal: controller.signal });
      const fallback = { match: 70, highlight: '表达完整，能结合专业背景作答', advice: '补充可量化的项目结果会更有说服力' };
      const parsed = parseAIJson<{ match?: unknown; highlight?: unknown; advice?: unknown }>(result.text, {});
      /* 严格清洗评估卡：match 取 0~100 整数，highlight / advice 非空才采用，防止空值覆盖兜底 */
      const evaluation = {
        match:
          typeof parsed.match === 'number' && Number.isFinite(parsed.match)
            ? Math.max(0, Math.min(100, Math.round(parsed.match)))
            : fallback.match,
        highlight:
          typeof parsed.highlight === 'string' && parsed.highlight.trim()
            ? parsed.highlight.trim().slice(0, 60)
            : fallback.highlight,
        advice:
          typeof parsed.advice === 'string' && parsed.advice.trim()
            ? parsed.advice.trim().slice(0, 80)
            : fallback.advice,
      };
      res.json({ ok: true, evaluation });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code;
      if (code === 'ABORTED') return;
      if (code === 'QUEUE_FULL') {
        res.status(503).json({ ok: false, error: 'AI 服务繁忙，请稍后重试', fallback: 'local' });
        return;
      }
      log('error', 'ai', '模拟面试调用失败', String(err));
      res.status(502).json({ ok: false, error: '模拟面试暂不可用，请回退本地引擎', fallback: 'local' });
    } finally {
      res.off('close', onClose);
    }
  });

  return router;
}
