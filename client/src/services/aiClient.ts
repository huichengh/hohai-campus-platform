/**
 * AI 副驾驶：前端不硬编码 Key、不引入 Node SDK。
 * 通道优先级：sessionStorage 临时 Key 直连智谱 → 后端 /api/ai/chat（串行队列 + 降级）→ 本地校内实时智能引擎。
 */

import { getConnectionMode } from './api';
import { getCampus, getCanteenNames, haversineKm, walkMinutes, formatKm } from '../shared/campusGeoConfig';
import type { CampusId, CareerIndustry, Course, DailyDish } from '../shared/types';
import { getBusRoutes } from '../shared/liveData';
import {
  currentUser,
  getCalibratedLibrarySeats,
  getGrowthPoints,
  getPoints,
  getTodayPoints,
  getViewedCampus,
  listCanteens,
  listCourses,
  listDishes,
  listProposals,
  recommendDish,
} from './dataService';
import { getLevel } from '../shared/utils';

export const AI_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
export const AI_TEXT_MODEL = 'glm-4-flash';
export const AI_VISION_MODEL = 'glm-4v-flash';
/** 智谱永久免费文本 / 视觉回退链（对话首选响应最快的 glm-4-flash） */
const AI_TEXT_MODELS = ['glm-4-flash', 'glm-4.7-flash', 'glm-z1-flash'];
const AI_VISION_MODELS = [AI_VISION_MODEL, 'glm-4.6v-flash'];
const KEY_STORAGE = 'szz.ai.key';

/** 多轮对话消息：只携带最近 10 轮（20 条）上下文 */
export interface AiMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** 无密公共 AI 网关：只允许域名，严禁任何 VITE_* 或前端源码出现 AI_API_KEY */
export const AI_GATEWAY = (import.meta.env.VITE_AI_GATEWAY_URL as string | undefined)?.replace(/\/+$/, '') ?? '';
const AI_API_BASE = AI_GATEWAY ? `${AI_GATEWAY}/api/ai` : '/api/ai';

/** 云端通道可用：独立网关优先，其次同源后端 */
export function aiCloudReady(): boolean {
  return Boolean(AI_GATEWAY) || getConnectionMode() === 'online';
}

const SYSTEM_PROMPT = `你是「水之子（Howave）」——河海大学智慧校园 AI 助手，服务江宁、西康路、常州三校区。
要求：
1. 秉承「实事求是」校训，优先结合给出的校内实时数据回答校园生活问题，数字不确定时坦诚说明，不编造。
2. 支持连续多轮自然对话：能围绕高等数学 / 水力学等课程答疑、考研校招规划、代码写作与日常聊天深入交流，可追问、可举例、可分点。
3. 严禁对课程、教师、社团打星、避雷或负面评价，保持中性正向表述。
4. 回答自然友好、简洁有信息量，一般 2~5 句；复杂问题可分点展开，不使用 Markdown 表格。
5. 涉及跨校区时明确校区名，不得混淆三校区地标与食堂。`;

export function getTempKey(): string {
  try {
    return sessionStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function setTempKey(key: string) {
  try {
    if (key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 清洗 <think> 思维链与 JSON 代码围栏 */
export function sanitizeAiText(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/```json\s*([\s\S]*?)```/gi, '$1')
    .replace(/```/g, '')
    .trim();
}

export function extractJson<T>(raw: string, fallback: T): T {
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

export interface ChatResult {
  text: string;
  source: 'cloud-direct' | 'cloud-server' | 'local';
  model: string;
}

async function callDirect(
  prompt: string,
  key: string,
  history: AiMessage[] = [],
  external?: AbortSignal,
): Promise<{ text: string; model: string }> {
  let lastError = '';
  for (const model of AI_TEXT_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 28000);
    const onAbort = () => ctrl.abort();
    external?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...history.map((m) => ({ role: m.role, content: m.content })),
            { role: 'user', content: prompt },
          ],
          temperature: 0.65,
          max_tokens: 1200,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`AI ${res.status}`);
      const data = (await res.json()) as {
        choices?: { message?: { content?: string; reasoning_content?: string } }[];
      };
      const message = data.choices?.[0]?.message;
      const text = sanitizeAiText(message?.content ?? '');
      // 推理模型只返回 reasoning_content 时直接换下一个模型，避免空答
      if (!text) throw new Error(message?.reasoning_content ? 'reasoning-only' : 'AI 返回为空');
      return { text, model };
    } catch (err) {
      /* 主动取消：立即终止，禁止继续换模型或降级 */
      if (external?.aborted) throw err;
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    }
  }
  throw new Error(lastError || 'AI 直连失败');
}

/** 直连视觉：同一组免费视觉模型逐个回退 */
async function callDirectVision(prompt: string, key: string, image: string): Promise<string> {
  let lastError = '';
  for (const model of AI_VISION_MODELS) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 20000);
    try {
      const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: image } },
              ],
            },
          ],
          temperature: 0.2,
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`AI vision ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = sanitizeAiText(data.choices?.[0]?.message?.content ?? '');
      if (!text) throw new Error('AI 视觉返回为空');
      return text;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(lastError || 'AI 视觉直连失败');
}

/**
 * 统一服务端 AI 请求：独立网关失败且同源后端在线时，自动回退 /api/ai 同路径。
 * /chat、/vision、/mock-interview 全部走同一套降级逻辑。
 */
async function postServerAi<T>(path: string, body: unknown, timeoutMs = 28000, external?: AbortSignal): Promise<T> {
  const attempt = async (base: string): Promise<T> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const onAbort = () => ctrl.abort();
    external?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await fetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error(`server ai ${res.status}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
      external?.removeEventListener('abort', onAbort);
    }
  };
  try {
    return await attempt(AI_API_BASE);
  } catch (err) {
    /* 主动取消：立即终止，不再回退同源后端 */
    if (external?.aborted) throw err;
    if (AI_GATEWAY && getConnectionMode() === 'online') {
      return attempt('/api/ai');
    }
    throw err;
  }
}

async function callServer(
  prompt: string,
  history: AiMessage[] = [],
  external?: AbortSignal,
): Promise<{ text: string; model: string }> {
  const data = await postServerAi<{ text?: string; model?: string }>(
    '/chat',
    { prompt, system: SYSTEM_PROMPT, history },
    28000,
    external,
  );
  const text = sanitizeAiText(data.text ?? '');
  if (!text) throw new Error('服务端 AI 返回为空');
  return { text, model: data.model || AI_TEXT_MODEL };
}

async function callServerVision(prompt: string, image: string): Promise<string> {
  const data = await postServerAi<{ text?: string }>('/vision', { prompt, image }, 20000);
  const text = sanitizeAiText(data.text ?? '');
  if (!text) throw new Error('服务端视觉返回为空');
  return text;
}

/** 当前校区实时数据快照（200 字内），随问答注入云端提示词 */
export function buildCampusContextSnapshot(): string {
  const campusId = getViewedCampus();
  const campus = getCampus(campusId);
  const crowd: Record<string, string> = { free: '空闲', medium: '适中', busy: '拥挤' };
  const canteens = listCanteens(campusId).slice(0, 3);
  const dishes = [...listDishes(campusId)]
    .filter((d) => d.status !== 'soldout')
    .sort((a, b) => b.heat - a.heat)
    .slice(0, 3);
  const seats = getCalibratedLibrarySeats(campusId);
  const bus = getBusRoutes(campusId)[0];
  const points = getPoints(currentUser().id);
  const growth = getGrowthPoints(currentUser().id);
  const level = getLevel(growth);
  const parts = [
    `【实时数据】${campus.shortName}：`,
    canteens.map((c) => `${c.name}${crowd[c.crowding] ?? ''}余座${c.aiSeats}`).join('、'),
    `；热菜${dishes.map((d) => `${d.name}¥${d.price}`).join('、') || '暂无'}`,
    `；图书馆余座${seats.reduce((sum, s) => sum + s.available, 0)}`,
    bus ? `；${bus.name}约${bus.nextMinutes}分钟` : '',
    `；用户${points}浪花·${level.current.name}`,
  ];
  return parts.join('').slice(0, 200);
}

export async function askAI(question: string, history: AiMessage[] = [], signal?: AbortSignal): Promise<ChatResult> {
  const contextual = `${question}\n\n${buildCampusContextSnapshot()}`;
  const memory = history.slice(-20);
  const key = getTempKey();
  if (key) {
    try {
      const result = await callDirect(contextual, key, memory, signal);
      return { text: result.text, source: 'cloud-direct', model: result.model };
    } catch (err) {
      /* 主动取消：立即终止，禁止继续降级或输出本地回答 */
      if (signal?.aborted) throw err;
    }
  }
  if (aiCloudReady()) {
    try {
      const result = await callServer(contextual, memory, signal);
      return { text: result.text, source: 'cloud-server', model: result.model };
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }
  if (signal?.aborted) throw new Error('AI 请求已取消');
  return { text: localAnswer(question), source: 'local', model: 'on-campus-engine' };
}

/* ------------------------------ 本地校内实时智能引擎 ------------------------------ */

const CATEGORY_LABEL: Record<string, string> = {
  meat: '荤菜',
  veg: '素菜',
  staple: '主食',
  soup: '汤品',
};

function localAnswer(q: string): string {
  const campusId = getViewedCampus();
  const campus = getCampus(campusId);
  const user = currentUser();
  const points = getPoints(user.id);
  const growth = getGrowthPoints(user.id);
  const level = getLevel(growth);

  if (/吃|饿|食堂|干饭|推荐|菜/.test(q)) {
    const dish = recommendDish(campusId);
    const canteens = listCanteens(campusId);
    const free = [...canteens].sort((a, b) => a.aiSeats - b.aiSeats).reverse()[0];
    if (!dish) return `${campus.name}当前菜牌暂未更新，稍后再来看看。`;
    return [
      `现在是${campus.name}，AI 建议去「${dish.name}」（${CATEGORY_LABEL[dish.category] ?? ''} ¥${dish.price}），当前热度 ${dish.heat}。`,
      `座位最宽松的是「${free.name}」，AI 估算余座 ${free.aiSeats} 个。`,
      `今日已获得 ${getTodayPoints(user.id)} 浪花，日报上限 50 分。`,
    ].join('\n');
  }

  if (/自习|座位|余位|图书馆|学习/.test(q)) {
    const seats = getCalibratedLibrarySeats(campusId);
    const best = [...seats].sort((a, b) => b.available - a.available)[0];
    return [
      `${campus.name}此刻余位最优：「${best.name}」约 ${best.available} 个空位（${best.openText}）。`,
      seats
        .slice(0, 2)
        .map((s) => `${s.name}：${s.available} 位`)
        .join('；'),
      '考试周建议 08:30 前入场，AI 预测 10:00 后余位会快速下降。',
    ].join('\n');
  }

  if (/校车|校巴|地铁|怎么去|拼车|公交/.test(q)) {
    const buses = getBusRoutes(campusId);
    const nearest = buses[0];
    return [
      `最近一班「${nearest.name}」还有 ${nearest.nextMinutes} 分钟，${nearest.from} → ${nearest.to}。`,
      buses
        .slice(1, 3)
        .map((b) => `${b.name}：${b.nextMinutes} 分钟后，${b.price}`)
        .join('；'),
      `跨校区校巴可在「校巴拼车」页查看全部班次与拼车信息。`,
    ].join('\n');
  }

  if (/积分|浪花|等级|段位/.test(q)) {
    return [
      `你当前有 ${points} 可用浪花，成长值 ${growth}，段位「${level.current.name}」。`,
      level.next ? `成长值再获得 ${level.next.min - growth} 分可升级为「${level.next.name}」。` : '已达到最高段位「百川治水官」。',
      '上报拥挤度 / 菜牌状态 +5，拍图上新 +10，首播 +20，点亮地标印章 +10 / +15。',
    ].join('\n');
  }

  if (/课|选课|旁听|老师|成绩/.test(q)) {
    return [
      '课程百科支持「三赢」：学生看中性光谱与考核结构，教师认领课程后可直接查收匿名建议。',
      '课表旁听页会实时标出空教室；宣讲会点击「加入我的课表」会真实写入周三第 7-8 节。',
      `你目前累计 ${points} 浪花，可在学业页查看绩点与学分构成。`,
    ].join('\n');
  }

  if (/报修|提案|建议|共创/.test(q)) {
    const list = listProposals(campusId);
    const processing = list.filter((p) => p.status === 'processing').length;
    return [
      `${campus.name}当前有 ${list.length} 条共创与报修事项，其中 ${processing} 条正在落地处理中。`,
      '写建议时点「AI 建言润色」，会自动补充背景、影响面与可执行方案，并标注「秉承实事求是校训」。',
      '附议 +1 可推动排序，提案可获 +5 浪花。',
    ].join('\n');
  }

  if (/你|谁|介绍|功能|怎么用/.test(q)) {
    return [
      '我是水之子（Howave）AI 副驾驶，连接三校区食堂、余座、校巴、课程与共创数据。',
      '可以问我：今天吃什么 / 图书馆还有座吗 / 校巴几点 / 我的浪花段位 / 帮我润色一条建议。',
      '所有回答基于河海三校区实时数据。',
    ].join('\n');
  }

  const dish = recommendDish(campusId);
  return [
    `已为你读取${campus.name}实时数据：${getCanteenNames(campusId).length} 个食堂、${listDishes(campusId).length} 道在架菜品。`,
    dish ? `今日 AI 首选「${dish.name}」¥${dish.price}，可去自选菜牌查看余量。` : '',
    '你可以继续问：今天吃什么、图书馆余座、校巴几点、我的段位。',
  ]
    .filter(Boolean)
    .join('\n');
}

/* ------------------------------ 文本润色 / 拍照识别 ------------------------------ */

export type PolishScene = 'proposal' | 'repair' | 'treehole' | 'course' | 'market';

const SCENE_TIP: Record<PolishScene, string> = {
  proposal: '已按「现状—影响—建议方案」结构提炼，可直接提交校园共创。',
  repair: '已补充位置、现象与期望处理时间，方便后勤快速定位。',
  treehole: '已保留真实感受并弱化情绪化表达，更适合公开讨论。',
  course: '已按「课堂风格—适配人群—学习建议」中性表述，不含打分与负面评价。',
  market: '已提炼成色、配件与交易方式，适合集市上架。',
};

export async function polishText(
  raw: string,
  scene: PolishScene,
): Promise<{ text: string; source: ChatResult['source']; tip: string }> {
  const trimmed = raw.trim();
  if (!trimmed) return { text: '', source: 'local', tip: '先写几句真实想法，AI 再帮你提炼。' };
  const prompt = `请把下面这段校园${scene === 'course' ? '课程体验' : scene === 'proposal' ? '建言' : scene === 'repair' ? '报修描述' : '内容'}润色为客观、具体、可执行的中文，控制在 120 字内，不要打分、不要负面评价、不要 Markdown：\n${trimmed}`;
  const key = getTempKey();
  if (key) {
    try {
      const { text } = await callDirect(prompt, key);
      return { text, source: 'cloud-direct', tip: SCENE_TIP[scene] };
    } catch {
      /* ignore */
    }
  }
  if (aiCloudReady()) {
    try {
      const { text } = await callServer(prompt);
      return { text, source: 'cloud-server', tip: SCENE_TIP[scene] };
    } catch {
      /* ignore */
    }
  }
  return { text: localPolish(trimmed, scene), source: 'local', tip: SCENE_TIP[scene] };
}

function localPolish(raw: string, scene: PolishScene): string {
  const clean = raw.replace(/[!！]{2,}/g, '！').replace(/\s+/g, ' ').trim();
  if (scene === 'proposal') {
    return [
      `【现状】${clean}`,
      '【影响】该问题影响本校区同学的日常使用体验，存在进一步扩散的可能。',
      '【建议】建议由相关职能部门现场核查，明确处理时限，并在落地后通过成果墙公示。',
    ].join('\n');
  }
  if (scene === 'repair') {
    return `【报修位置】校内（可在下方补充具体楼栋楼层）\n【现象】${clean}\n【期望】建议 24 小时内上门处理，处理完成后短信或站内通知确认。`;
  }
  if (scene === 'course') {
    return `课堂以${clean}为主，节奏清晰，适合愿意课前预习、课后及时复盘的同学。建议提前浏览课件，带着问题听课，并利用答疑时间深入讨论。`;
  }
  if (scene === 'market') {
    return `${clean}。成色良好，配件齐全，支持校内当面验货，交易地点可在约定楼栋自提。`;
  }
  return `${clean}。希望听听大家的看法，也欢迎补充更多细节。`;
}

export interface FoodRecognition {
  name: string;
  category: 'meat' | 'veg' | 'staple' | 'soup';
  price: number;
  desc: string;
  source: ChatResult['source'];
}

export async function recognizeFood(imageDataUrl: string): Promise<FoodRecognition> {
  const key = getTempKey();
  const prompt =
    '识别这张食堂菜品照片，返回严格 JSON：{"name":"菜名(不超过8字)","category":"meat|veg|staple|soup","price":数字,"desc":"20字内描述"}，不要输出其他内容。';
  if (key) {
    try {
      const text = await callDirectVision(prompt, key, imageDataUrl);
      const parsed = extractJson<Partial<FoodRecognition>>(text, {});
      if (parsed.name) {
        return {
          name: parsed.name,
          category: parsed.category ?? 'meat',
          price: parsed.price ?? 12,
          desc: parsed.desc ?? 'AI 识别菜品，欢迎补充口味评价',
          source: 'cloud-direct',
        };
      }
    } catch {
      /* 降级 */
    }
  }
  if (aiCloudReady()) {
    try {
      const text = await callServerVision(prompt, imageDataUrl);
      const parsed = extractJson<Partial<FoodRecognition>>(text, {});
      if (parsed.name) {
        return {
          name: parsed.name,
          category: parsed.category ?? 'meat',
          price: parsed.price ?? 12,
          desc: parsed.desc ?? 'AI 识别菜品，欢迎补充口味评价',
          source: 'cloud-server',
        };
      }
    } catch {
      /* 静默回退本地兜底 */
    }
  }
  /* 云端不可用时不伪造菜名，交由页面提示手动填写或选用示例菜图 */
  return { name: '', category: 'meat', price: 12, desc: '', source: 'local' };
}

export const AI_SUGGESTIONS = [
  '江宁现在哪间食堂不挤？',
  '水利类专业课怎么选更稳？',
  '我的浪花积分能换什么福利？',
];

/** 计算校区到周边真实 POI 的距离与耗时（供地图页与 AI 使用） */
export function nearbyPoiDistances(campusId: CampusId) {
  const campus = getCampus(campusId);
  const gate = campus.landmarks.find((l) => l.category === 'gate') ?? { lat: campus.center.lat, lng: campus.center.lng };
  return campus.externals.map((poi) => {
    const km = haversineKm({ lat: gate.lat, lng: gate.lng }, poi);
    return {
      ...poi,
      km,
      text: formatKm(km),
      walk: walkMinutes(km),
    };
  });
}

/* ------------------------------ 六大 AI 接口契约 ------------------------------ */
/* Session 5 接入智谱云端时保持函数签名不变，仅替换内部实现。 */

export interface MealRecommendation {
  text: string;
  dish: DailyDish | null;
  canteenName: string;
  source: ChatResult['source'];
}

export interface CourseMatch {
  text: string;
  courses: Course[];
  source: ChatResult['source'];
}

/** 1. 通用问答：三校区实时数据 + 云端优先 */
export async function chat(question: string): Promise<ChatResult> {
  if (!question.trim()) {
    return { text: '可以问我想吃什么、哪间食堂不挤、图书馆余座或校巴时刻。', source: 'local', model: 'localAiEngine' };
  }
  return askAI(question);
}

/** 3. 课程匹配：校区硬过滤 + 关键词 / 意图特征打分，避免整句 includes 失效 */
export async function matchCourse(query: string, campusId?: CampusId): Promise<CourseMatch> {
  const cid = campusId ?? getViewedCampus();
  const kw = query.trim();
  const pool = listCourses().filter((c) => c.campusIds.includes(cid));
  if (!kw) {
    const top = [...pool].sort((a, b) => b.heat - a.heat).slice(0, 3);
    return {
      text: top.length ? `为你列出当前校区热度最高的 ${top.length} 门课：${top.map((c) => c.name).join('、')}。` : '当前校区暂未匹配到课程。',
      courses: top,
      source: 'local',
    };
  }

  const wantsPractice = /实践|动手|实验|项目|实操/.test(kw);
  const wantsTheory = /理论|推导|证明|数学|计算|基础/.test(kw);
  const hourLimitMatch = kw.match(/(?:不超过|少于|以内|小时内|每周)\s*(\d+(?:\.\d+)?)\s*小时/) ?? kw.match(/(\d+(?:\.\d+)?)\s*小时(?:以内|内|以下)/);
  const hourLimit = hourLimitMatch ? Number(hourLimitMatch[1]) : null;
  const KEYWORDS = ['水力学', '数学', '高数', '物理', '编程', '数据结构', '算法', '工程', '制图', '思政', '英语', '写作', '实践', '实验', '理论', '考研', '竞赛', '水利', '电网', '经济', '管理'];

  const scored = pool
    .map((course) => {
      const text = [course.name, course.teacher, course.college, course.styleTags.join(' '), course.fitTags.join(' '), course.aiGuide].join(' ');
      let score = 0;
      const practice = course.styleSpectrum.practice;
      if (wantsPractice) score += practice / 10;
      if (wantsTheory) score += (100 - practice) / 10;
      if (/考研/.test(kw) && /数学|水力学|高等数学/.test(course.name)) score += 12;
      if (/水利/.test(kw) && /水利|水力学/.test(course.name)) score += 10;
      KEYWORDS.forEach((k) => {
        if (kw.includes(k) && text.includes(k)) score += 8;
      });
      [course.name, course.teacher, course.college, ...course.styleTags, ...course.fitTags].forEach((field) => {
        if (field && kw.includes(field) && field.length >= 2) score += 10;
      });
      if (hourLimit !== null && course.weeklyHours > hourLimit) return { course, score: -1 };
      return { course, score: score + course.heat / 200 };
    })
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.course);

  return {
    text: scored.length
      ? `为你匹配到 ${scored.length} 门课程：${scored.map((c) => `${c.name}（${c.teacher}）`).join('、')}。`
      : '暂未匹配到课程，可换个关键词，例如「水力学」「张教授」。',
    courses: scored,
    source: 'local',
  };
}

/** 6. 闲置物品识别：返回名称、分类、成色、参考价与描述 */
export type ItemSampleKey = 'textbook' | 'headphone';

export interface ItemRecognition {
  name: string;
  category: string;
  condition: string;
  price: number;
  desc: string;
  source: ChatResult['source'];
}

const ITEM_SAMPLES: Record<ItemSampleKey, Omit<ItemRecognition, 'source'>> = {
  textbook: {
    name: '《水力学》教材 + 期末真题册',
    category: '教材书籍',
    condition: '九成新',
    price: 26,
    desc: '张教授课程指定教材，内页笔记整洁，附赠 2025 秋期末真题与公式表。',
  },
  headphone: {
    name: '主动降噪蓝牙耳机',
    category: '数码电子',
    condition: '九五新',
    price: 168,
    desc: '降噪正常，配件含充电仓与两副耳塞，图书馆自习很安静。',
  },
};

export async function analyzeItem(imageDataUrl: string, sample?: ItemSampleKey): Promise<ItemRecognition> {
  const key = getTempKey();
  const prompt =
    '识别这张二手商品照片，返回严格 JSON：{"name":"商品名(不超过14字)","category":"教材书籍|数码电子|生活用品|运动户外|代步出行|文创收藏","condition":"全新|九五新|九成新|八成新|七成新","price":建议售价数字,"desc":"30字内成色与配件描述"}，不要输出其他内容。';
  if (key) {
    try {
      const text = await callDirectVision(prompt, key, imageDataUrl);
      const parsed = extractJson<Partial<ItemRecognition>>(text, {});
      if (parsed.name) {
        return {
          name: parsed.name,
          category: parsed.category ?? '生活用品',
          condition: parsed.condition ?? '九成新',
          price: parsed.price ?? 30,
          desc: parsed.desc ?? '成色良好，支持校内面交验货。',
          source: 'cloud-direct',
        };
      }
    } catch {
      /* 降级到本地识别 */
    }
  }
  if (aiCloudReady()) {
    try {
      const text = await callServerVision(prompt, imageDataUrl);
      const parsed = extractJson<Partial<ItemRecognition>>(text, {});
      if (parsed.name) {
        return {
          name: parsed.name,
          category: parsed.category ?? '生活用品',
          condition: parsed.condition ?? '九成新',
          price: parsed.price ?? 30,
          desc: parsed.desc ?? '成色良好，支持校内面交验货。',
          source: 'cloud-server',
        };
      }
    } catch {
      /* 静默回退本地识别 */
    }
  }
  const fallbackKey: ItemSampleKey = sample ?? (imageDataUrl.length % 2 === 0 ? 'textbook' : 'headphone');
  return { ...ITEM_SAMPLES[fallbackKey], source: 'local' };
}

/* ------------------------------ 校招 AI 模拟面试（3 题） ------------------------------ */

export interface MockQuestion {
  q: string;
  reference: string;
}

export interface MockEvaluation {
  match: number;
  highlight: string;
  advice: string;
  source: ChatResult['source'];
}

const INTERVIEW_BANK: Record<CareerIndustry, MockQuestion[]> = {
  水利央国企: [
    { q: '请用一分钟介绍自己，并说明为什么选择水利行业？', reference: '我主修水利水电工程，做过流域水文课程设计，熟悉水文计算与防洪调度，希望把专业能力用在国家水网建设上。' },
    { q: '如果汛期水位快速上涨，你会如何参与应急处置？', reference: '先按预案上报并核对水情数据，配合值班调度完成预警发布，同时记录处置过程，事后复盘完善预案。' },
    { q: '谈谈你对长江大保护与智慧水利的理解。', reference: '长江大保护强调系统治理，智慧水利通过监测感知与模型预测提升调度效率，两者结合能兼顾生态与安全。' },
  ],
  电网能源: [
    { q: '为什么选择电网行业？你了解哪些岗位方向？', reference: '电网关系能源安全，我关注继电保护与新能源并网方向，课程与实习都围绕电力系统展开。' },
    { q: '发现设备出现异常告警，你会怎么处理？', reference: '先确认告警等级与影响范围，按规程隔离故障并上报，配合检修人员完成消缺和记录。' },
    { q: '新能源大规模接入对电网有什么挑战？', reference: '出力波动带来调峰与消纳压力，需要储能、需求响应与更精细的预测调度协同解决。' },
  ],
  基建交通: [
    { q: '请介绍一个你参与过的工程或课程设计项目。', reference: '我参与过校园排水改造课程设计，负责汇水面积计算与管径选型，最终方案通过答辩并优化了造价。' },
    { q: '项目工期紧张时，你如何协调质量与进度？', reference: '先拆解关键线路，明确质量控制点，采用样板引路与日清日结，把风险提前暴露在例会中解决。' },
    { q: '你如何看待一线项目驻场工作？', reference: '驻场能最快理解现场约束，我愿意从一线做起，把图纸与现场差异及时反馈给设计团队。' },
  ],
  互联网AI: [
    { q: '请介绍一个你做的数据分析或算法项目。', reference: '我用校园客流数据做了用餐高峰预测，完成特征工程与模型对比，准确率提升约 12%。' },
    { q: '手撕代码时你如何保证边界情况正确？', reference: '先明确输入输出与约束，写出主逻辑后补充空值、重复与极端规模测试，再优化复杂度。' },
    { q: '为什么选择把 AI 用在水利或校园场景？', reference: '行业数据价值高但数字化程度不足，AI 能在预测与调度上产生直接效益，也符合我的专业背景。' },
  ],
  选调: [
    { q: '请结合经历谈谈你为什么报考选调生？', reference: '我在校期间参与基层志愿服务，理解政策落地的难点，希望把专业能力带到基层治理一线。' },
    { q: '如果被分配到乡镇，你如何快速开展工作？', reference: '先走访摸清村情与群众诉求，建立问题台账，向前辈学习群众工作方法，从小事做起建立信任。' },
    { q: '谈谈你对共同富裕与基层治理的理解。', reference: '共同富裕需要产业与公共服务协同，基层治理要把政策转成群众可感知的服务，注重参与和公开。' },
  ],
};

function companySeed(text: string): number {
  return text.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
}

/** 按河海特色行业生成 3 道高频面试题（本地即时，不依赖网络） */
export function mockInterviewQuestions(company: string, industry: CareerIndustry): MockQuestion[] {
  const bank = INTERVIEW_BANK[industry] ?? INTERVIEW_BANK['水利央国企'];
  const offset = companySeed(company) % bank.length;
  return [0, 1, 2].map((i) => bank[(offset + i) % bank.length]);
}

function normalizeQuestions(raw: unknown): MockQuestion[] {
  if (!Array.isArray(raw)) return [];
  const list = raw
    .map((item) => {
      const o = item as { q?: unknown; reference?: unknown; a?: unknown };
      const q = typeof o.q === 'string' ? o.q.trim() : '';
      const reference =
        typeof o.reference === 'string' ? o.reference.trim() : typeof o.a === 'string' ? o.a.trim() : '';
      return { q, reference };
    })
    .filter((x) => x.q && x.reference);
  return list.length >= 3 ? list.slice(0, 3) : [];
}

/** 优先云端实时出题，失败静默回退本地题库（零报错） */
export async function fetchMockInterviewQuestions(
  company: string,
  title: string,
  industry: CareerIndustry,
): Promise<{ questions: MockQuestion[]; source: ChatResult['source'] }> {
  const local = mockInterviewQuestions(company, industry);
  const prompt = `你是河海大学校招面试官。请为「${company}」的「${title}」岗位（行业：${industry}）出 3 道高频面试真题，并给出每题 40 字内的参考回答。严格输出 JSON：{"questions":[{"q":"题目","reference":"参考回答"}]}，不要输出其他内容。`;
  const key = getTempKey();
  if (key) {
    try {
      const { text } = await callDirect(prompt, key);
      const parsed = extractJson<{ questions?: unknown }>(text, {});
      const questions = normalizeQuestions(parsed.questions);
      if (questions.length) return { questions, source: 'cloud-direct' };
    } catch {
      /* 静默回退 */
    }
  }
  if (aiCloudReady()) {
    try {
      const data = await postServerAi<{ questions?: unknown }>(
        '/mock-interview',
        { action: 'questions', company, title, industry },
        20000,
      );
      const questions = normalizeQuestions(data.questions);
      if (questions.length) return { questions, source: 'cloud-server' };
    } catch {
      /* 静默回退 */
    }
  }
  return { questions: local, source: 'local' };
}

const ADVICE_BANK: Record<CareerIndustry, string> = {
  水利央国企: '补充一条与水情数据或防洪调度相关的量化成果，会更有说服力。',
  电网能源: '回答中加上规程编号或安全操作顺序，能体现现场意识。',
  基建交通: '用「背景—动作—结果」讲项目，补上工期或造价的量化结果。',
  互联网AI: '把项目指标讲成可对比的数字，并说明你负责的具体模块。',
  选调: '多结合一个真实的群众工作案例，避免只讲宏观概念。',
};

/** 3 题答完即时评估：云端优先，异常自动回退本地规则，零 429 报错 */
export async function evaluateMockInterview(input: {
  company: string;
  title: string;
  industry: CareerIndustry;
  qa: { q: string; a: string }[];
}): Promise<MockEvaluation> {
  const { company, title, industry, qa } = input;
  const prompt = `你是河海大学校招面试官。岗位：${company} · ${title}（${industry}）。候选人 3 题回答如下：
${qa.map((item, i) => `${i + 1}. ${item.q}\n回答：${item.a || '（未回答）'}`).join('\n')}
请严格输出 JSON：{"match":0-100,"highlight":"一条回答亮点(30字内)","advice":"一条针对性改进建议(40字内)"}，不要输出其他内容。`;

  const key = getTempKey();
  if (key) {
    try {
      const { text } = await callDirect(prompt, key);
      const parsed = extractJson<Partial<MockEvaluation>>(text, {});
      if (typeof parsed.match === 'number' && parsed.highlight && parsed.advice) {
        return {
          match: Math.max(0, Math.min(100, Math.round(parsed.match))),
          highlight: parsed.highlight,
          advice: parsed.advice,
          source: 'cloud-direct',
        };
      }
    } catch {
      /* 继续降级 */
    }
  }
  if (aiCloudReady()) {
    try {
      const data = await postServerAi<{ evaluation?: Partial<MockEvaluation> }>(
        '/mock-interview',
        { action: 'evaluate', company, title, industry, qa },
        20000,
      );
      const parsed = data.evaluation ?? {};
      if (typeof parsed.match === 'number' && parsed.highlight && parsed.advice) {
        return {
          match: Math.max(0, Math.min(100, Math.round(parsed.match))),
          highlight: parsed.highlight,
          advice: parsed.advice,
          source: 'cloud-server',
        };
      }
    } catch {
      /* 继续降级 */
    }
  }

  const answered = qa.map((x) => x.a.trim()).filter(Boolean);
  const chars = answered.join('').length;
  const keywordBonus = /河海|水利|数据|项目|团队|规程|调度|实习/.test(answered.join('')) ? 6 : 0;
  const match = Math.max(52, Math.min(96, 62 + Math.min(24, Math.round(chars / 9)) + keywordBonus));
  const first = answered[0] ?? '暂未作答';
  return {
    match,
    highlight: first.length > 28 ? `${first.slice(0, 28)}…` : first,
    advice: ADVICE_BANK[industry] ?? ADVICE_BANK['水利央国企'],
    source: 'local',
  };
}

/** 本地实时引擎（Session 5 云端不可用时的兜底） */
export const localAiEngine = {
  chat,
  matchCourse,
  analyzeItem,
  mockInterviewQuestions,
  evaluateMockInterview,
};
