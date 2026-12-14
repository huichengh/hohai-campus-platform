/**
 * AI 副驾驶：前端不硬编码 Key、不引入 Node SDK。
 * 通道优先级：sessionStorage 临时 Key 直连智谱 → 后端 /api/ai/chat（串行队列 + 降级）→ 本地校内实时智能引擎。
 */

import { getConnectionMode } from './api';
import { getCampus, getCanteenNames, haversineKm, walkMinutes, formatKm } from '../shared/campusGeoConfig';
import type { CampusId, Course, DailyDish } from '../shared/types';
import { getBusRoutes, getLibrarySeats } from '../shared/liveData';
import {
  currentUser,
  getPoints,
  getTodayPoints,
  getViewedCampus,
  listCanteens,
  listCourses,
  listDishes,
  listPointLogs,
  listProposals,
  recommendDish,
} from './dataService';
import { getLevel } from '../shared/utils';

export const AI_BASE_URL = 'https://open.bigmodel.cn/api/paas/v4';
export const AI_TEXT_MODEL = 'glm-4.7-flash';
export const AI_FALLBACK_MODEL = 'glm-z1-flash';
export const AI_VISION_MODEL = 'glm-4.6v-flash';
const KEY_STORAGE = 'szz.ai.key';

const SYSTEM_PROMPT = `你是「水之子」——河海大学智慧校园 AI 副驾驶，服务江宁、西康路、常州三校区。
要求：
1. 秉承「实事求是」校训，只基于给定的校内实时数据给出客观、可执行的建议，不编造数字。
2. 严禁对课程、教师、社团进行打星、避雷或负面评价，保持中性正向表述。
3. 回答控制在 120 字以内，必要时用 2-3 个短句分行，不使用 Markdown 表格。
4. 涉及跨校区时明确校区名，不得混淆三校区地标与食堂。`;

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

async function callDirect(prompt: string, key: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 16000);
  try {
    const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: AI_TEXT_MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: prompt },
        ],
        temperature: 0.6,
        max_tokens: 600,
      }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`AI ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = sanitizeAiText(data.choices?.[0]?.message?.content ?? '');
    if (!text) throw new Error('AI 返回为空');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function callServer(prompt: string): Promise<string> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 16000);
  try {
    const res = await fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, system: SYSTEM_PROMPT }),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`server ai ${res.status}`);
    const data = (await res.json()) as { text?: string };
    const text = sanitizeAiText(data.text ?? '');
    if (!text) throw new Error('服务端 AI 返回为空');
    return text;
  } finally {
    clearTimeout(timer);
  }
}

export async function askAI(question: string): Promise<ChatResult> {
  const key = getTempKey();
  if (key) {
    try {
      const text = await callDirect(question, key);
      return { text, source: 'cloud-direct', model: AI_TEXT_MODEL };
    } catch {
      /* 直连失败继续降级 */
    }
  }
  if (getConnectionMode() === 'online') {
    try {
      const text = await callServer(question);
      return { text, source: 'cloud-server', model: AI_TEXT_MODEL };
    } catch {
      /* 降级到本地 */
    }
  }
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
  const level = getLevel(points);
  const text = q.toLowerCase();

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
    const seats = getLibrarySeats(campusId);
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
      `你当前有 ${points} 浪花积分，段位「${level.current.name}」。`,
      level.next ? `再获得 ${level.next.min - points} 分可升级为「${level.next.name}」。` : '已达到最高段位「百川治水官」。',
      '上报拥挤度 / 菜牌状态 +5，拍图上新 +10，首播 +20，点亮文化印章 +10。',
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
      '我是水之子 AI 副驾驶，连接三校区食堂、余座、校巴、课程与共创数据。',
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
      const text = await callDirect(prompt, key);
      return { text, source: 'cloud-direct', tip: SCENE_TIP[scene] };
    } catch {
      /* ignore */
    }
  }
  if (getConnectionMode() === 'online') {
    try {
      const text = await callServer(prompt);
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
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: AI_VISION_MODEL,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
          temperature: 0.2,
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = extractJson<Partial<FoodRecognition>>(
          data.choices?.[0]?.message?.content ?? '',
          {},
        );
        if (parsed.name) {
          return {
            name: parsed.name,
            category: parsed.category ?? 'meat',
            price: parsed.price ?? 12,
            desc: parsed.desc ?? 'AI 识别菜品，欢迎补充口味评价',
            source: 'cloud-direct',
          };
        }
      }
    } catch {
      /* 降级 */
    }
  }
  const fallback: FoodRecognition[] = [
    { name: '香煎鸡排', category: 'meat', price: 12, desc: '外酥里嫩，刚出锅', source: 'local' },
    { name: '清炒时蔬', category: 'veg', price: 5, desc: '清爽少油，分量足', source: 'local' },
    { name: '番茄鸡蛋面', category: 'staple', price: 9, desc: '汤头浓郁，暖胃', source: 'local' },
    { name: '紫菜蛋花汤', category: 'soup', price: 3, desc: '免费续汤，清淡', source: 'local' },
  ];
  const pick = fallback[Math.floor(Math.random() * fallback.length)];
  return pick;
}

export const AI_SUGGESTIONS = [
  '今天吃什么？帮我避开爆满食堂',
  '图书馆现在还有座位吗',
  '去南京南站怎么走，校巴几点',
  '我的浪花积分能换什么',
  '帮我润色一条校园共创建议',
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

/** 2. 本命菜推荐：读取当前校区实时菜牌与热度 */
export async function recommendMeal(campusId?: CampusId, taste = ''): Promise<MealRecommendation> {
  const cid = campusId ?? getViewedCampus();
  const dishes = listDishes(cid).filter((d) => d.status !== 'soldout');
  if (!dishes.length) {
    return { text: '本校区今日菜牌还在上新，稍后再来看看。', dish: null, canteenName: '', source: 'local' };
  }
  const prefer = taste ? dishes.filter((d) => d.name.includes(taste) || d.category === taste) : [];
  const pool = prefer.length ? prefer : dishes;
  const dish = [...pool].sort((a, b) => b.heat - a.heat)[0];
  const canteen = listCanteens(cid).find((c) => c.id === dish.canteenId);
  const canteenName = canteen?.name ?? '本校区食堂';
  return {
    text: `推荐${canteenName}的「${dish.name}」，¥${dish.price}，当前热度 ${dish.heat}，建议错峰前往。`,
    dish,
    canteenName,
    source: 'local',
  };
}

/** 3. 课程匹配：按关键词匹配课程名、教师、风格与适配人群标签 */
export async function matchCourse(query: string, campusId?: CampusId): Promise<CourseMatch> {
  const cid = campusId ?? getViewedCampus();
  const kw = query.trim();
  const courses = listCourses()
    .filter((c) => c.campusIds.includes(cid))
    .filter((c) =>
      !kw
        ? true
        : [c.name, c.teacher, c.college, c.styleTags.join(' '), c.fitTags.join(' '), c.aiGuide].join(' ').includes(kw),
    )
    .slice(0, 3);
  return {
    text: courses.length
      ? `为你匹配到 ${courses.length} 门课程：${courses.map((c) => `${c.name}（${c.teacher}）`).join('、')}。`
      : '暂未匹配到课程，可换个关键词，例如「水力学」「张教授」。',
    courses,
    source: 'local',
  };
}

/** 4. 课程体验润色：中性表述，严禁打分与负面评价 */
export async function polishReview(raw: string) {
  return polishText(raw, 'course');
}

/** 5. 校园建言润色：现状—影响—建议三段式 */
export async function polishProposal(raw: string) {
  return polishText(raw, 'proposal');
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
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(`${AI_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: AI_VISION_MODEL,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } },
              ],
            },
          ],
          temperature: 0.2,
        }),
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const parsed = extractJson<Partial<ItemRecognition>>(data.choices?.[0]?.message?.content ?? '', {});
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
      }
    } catch {
      /* 降级到本地识别 */
    }
  }
  const fallbackKey: ItemSampleKey = sample ?? (imageDataUrl.length % 2 === 0 ? 'textbook' : 'headphone');
  return { ...ITEM_SAMPLES[fallbackKey], source: 'local' };
}

/** 本地实时引擎（Session 5 云端不可用时的兜底） */
export const localAiEngine = {
  chat,
  recommendMeal,
  matchCourse,
  polishReview,
  polishProposal,
  analyzeItem,
};
