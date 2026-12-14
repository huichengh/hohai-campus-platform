import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import type { ErrorRequestHandler } from 'express';
import { PrismaClient } from '@prisma/client';
import { queueSize } from './services/aiService';
import { log, logDir, requestLogger } from './lib/logger';
import { createIotRouter } from './routes/iot';
import { createAiRouter } from './routes/ai';
import { CAMPUS_META } from './shared/campusGeoConfig';

const APP_VERSION = '1.6.7';
const APP_BUILD = '2026.12.14';
const PORT = Number(process.env.PORT || 8787);
const prisma = new PrismaClient();
const startedAt = Date.now();

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(requestLogger());
app.use('/api/iot', createIotRouter(prisma));
app.use('/api/ai', createAiRouter());

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

app.get('/api/health', async (_req, res) => {
  let db = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    db = true;
  } catch (err) {
    log('warn', 'db', 'SQLite 未就绪', String(err));
  }
  res.json({
    ok: true,
    app: '水之子 ShuiZhiZi',
    version: APP_VERSION,
    build: APP_BUILD,
    uptime: Math.round((Date.now() - startedAt) / 1000),
    db,
    aiConfigured: Boolean(process.env.AI_API_KEY),
    aiModel: process.env.AI_TEXT_MODEL || 'glm-4.7-flash',
    aiQueue: queueSize(),
    logDir: logDir(),
    now: new Date().toISOString(),
  });
});

app.get('/api/version', (_req, res) => {
  res.json({
    version: APP_VERSION,
    build: APP_BUILD,
    channel: 'stable',
    schema: 'db-v10',
    engine: 'Express · Prisma 6 · SQLite · 智谱 BigModel',
    history: [
      {
        version: '1.6.7',
        date: '2026-12-14',
        highlights: [
          '河海专属徽章与透底浪花水印上线，favicon / apple-touch-icon 与首屏加载动效同步',
        ],
      },
      {
        version: '1.6.6',
        date: '2026-12-14',
        highlights: [
          '二级页顶栏下滚隐藏、上滚显示的滚动方向交互',
          '兼容手机壳滚动容器与真机视口，首页与地图顶栏常驻',
        ],
      },
      {
        version: '1.6.5',
        date: '2026-12-14',
        highlights: [
          '沉浸式大海蓝顶栏铺满灵动岛区域，消除顶部白色留白条',
          '统一 --app-safe-top 安全距离，搜索占位文案精简防截断',
        ],
      },
      {
        version: '1.6.4',
        date: '2026-12-14',
        highlights: [
          '首页顶栏两行重排，恢复居中「水之子」品牌标识',
          '移动端刘海 / 灵动岛安全区与 PC 手机壳顶部占位适配',
        ],
      },
      {
        version: '1.6.3',
        date: '2026-12-14',
        highlights: [
          '版本号统一至 v1.6.3，「我的」页底部精简为「水之子 v1.6.3」',
          '本地缓存版本键统一为 db-v10，前后端双轨数据结构保持不变',
        ],
      },
      {
        version: '1.6.0',
        date: '2026-12-14',
        highlights: [
          '智谱国内免费云端 AI 接入：1 并发串行队列、超时重试、备用模型与输出清洗，免费额度零 429',
          '学业成长四频道：三赢课程百科 / 考研校招 / 资料共享 / 课表旁听，教师工作台可真实查收私密建议',
          '我的 C 位内嵌统一认证与三端自适应：学生宿舍、后勤工作台、教师反馈信箱一键直达',
          '河海福利商城三专区：杂志社联名文创、大牌学生特权、免费打印券 / 置顶卡 / 4 套海宝 Live2D 皮肤',
        ],
      },
      {
        version: '1.4.0',
        date: '2026-12-13',
        highlights: [
          'Leaflet 三级底图兜底与 4 图层切换，文化印章与 Live2D 海宝联动',
          '宿舍生活三子 Tab：洗衣机按次购买、云打印取件码、教学楼咖啡取杯码',
          '自习打卡 / 校准余座、拼车大厅占坑、报修建言成果墙与 AI 润色示例',
        ],
      },
      {
        version: '1.3.0',
        date: '2026-12-13',
        highlights: [
          '底部 5 Tab 重排与「我的」居中 C 位主按钮',
          '智慧干饭众包客流、示例菜图与消息中心分类成就',
          '后勤工作台 Tab 深链与三校区浏览解耦',
        ],
      },
      {
        version: '1.2.0',
        date: '2026-12-13',
        highlights: [
          'IoT 硬件预留层：设备列表、下单、查单与厂商回调，订单落 CampusRecord',
          '三端账号体系与三校区设备 / 宿管公告种子数据同步',
          'AI 六大能力接口契约与本地实时引擎兜底',
        ],
      },
      {
        version: '1.1.0',
        date: '2026-12-13',
        highlights: [
          '统一后勤服务端（食堂 / 宿管 / 物业）与 /staff-workbench 三个子 Tab',
          '宿管公告按校区 + 楼栋定向推送、报修工单流转与自助设备状态管理',
          '动态通行码随角色自适应，全站保持极简三端身份体系',
        ],
      },
      {
        version: '1.0.0',
        date: '2026-12-13',
        highlights: [
          '五方共赢全链路、三校区数据隔离与乐观秒开双轨引擎',
          'AI 串行队列 + 备用模型降级 + JSON/<think> 清洗',
          '运行日志落盘 logs/app.log，客户端错误静默上报',
        ],
      },
    ],
  });
});

app.get('/api/bootstrap', async (_req, res) => {
  const [users, canteens, dishes, posts, records] = await Promise.all([
    prisma.user.findMany({ orderBy: { createdAt: 'asc' } }),
    prisma.canteen.findMany({ orderBy: { name: 'asc' } }),
    prisma.dailyDish.findMany({ orderBy: { heat: 'desc' } }),
    prisma.communityPost.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.campusRecord.findMany({ orderBy: { createdAt: 'desc' }, take: 50 }),
  ]);
  res.json({ ok: true, campus: CAMPUS_META, users, canteens, dishes, posts, records });
});

app.get('/api/users', async (_req, res) => {
  res.json({ ok: true, users: await prisma.user.findMany({ orderBy: { createdAt: 'asc' } }) });
});

app.get('/api/canteens', async (req, res) => {
  const campusId = str(req.query.campusId);
  res.json({
    ok: true,
    canteens: await prisma.canteen.findMany({
      where: campusId ? { campusId } : undefined,
      orderBy: { name: 'asc' },
    }),
  });
});

app.get('/api/dishes', async (req, res) => {
  const campusId = str(req.query.campusId);
  res.json({
    ok: true,
    dishes: await prisma.dailyDish.findMany({
      where: campusId ? { campusId } : undefined,
      orderBy: { heat: 'desc' },
    }),
  });
});

app.get('/api/records', async (req, res) => {
  const kind = str(req.query.kind);
  const campusId = str(req.query.campusId);
  res.json({
    ok: true,
    records: await prisma.campusRecord.findMany({
      where: { ...(kind ? { kind } : {}), ...(campusId ? { campusId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
  });
});

app.post('/api/client-logs', (req, res) => {
  const body = req.body as { entries?: unknown; version?: unknown };
  const entries = Array.isArray(body?.entries) ? body.entries.slice(0, 50) : [];
  entries.forEach((raw) => {
    const e = raw as { level?: string; scope?: string; message?: string; ts?: string };
    const level = e.level === 'error' || e.level === 'warn' ? e.level : 'info';
    log(level, `client:${str(e.scope, 'unknown')}`, str(e.message, '(empty)'), { ts: e.ts, version: body.version });
  });
  res.json({ ok: true, received: entries.length });
});

async function handleMirror(action: string, payload: Record<string, unknown>) {
  switch (action) {
    case 'crowding': {
      const id = str(payload.canteenId);
      const level = str(payload.level, 'medium');
      if (id) await prisma.canteen.update({ where: { id }, data: { crowding: level } }).catch(() => undefined);
      break;
    }
    case 'dish-status': {
      const id = str(payload.dishId);
      const status = str(payload.status, 'enough');
      if (id) await prisma.dailyDish.update({ where: { id }, data: { status } }).catch(() => undefined);
      break;
    }
    case 'dish-push': {
      const id = str(payload.dishId);
      if (id) {
        await prisma.dailyDish
          .update({
            where: { id },
            data: { pushedAt: new Date(), boostUntil: new Date(Date.now() + 3 * 3600 * 1000), status: 'fresh' },
          })
          .catch(() => undefined);
      }
      break;
    }
    case 'dish-publish': {
      const canteenId = str(payload.canteenId);
      const name = str(payload.name);
      if (!canteenId || !name) break;
      const canteen = await prisma.canteen.findUnique({ where: { id: canteenId } });
      if (!canteen) break;
      const exists = await prisma.dailyDish.findFirst({ where: { canteenId, name } });
      if (exists) {
        await prisma.dailyDish.update({ where: { id: exists.id }, data: { image: str(payload.image, exists.image), price: num(payload.price, exists.price), status: 'fresh' } });
      } else {
        await prisma.dailyDish.create({
          data: {
            canteenId,
            campusId: canteen.campusId,
            name,
            category: str(payload.category, 'meat'),
            price: num(payload.price, 10),
            image: str(payload.image),
            status: 'fresh',
            publishedBy: 'user_student_1',
            pushedAt: new Date(),
            boostUntil: new Date(Date.now() + 3 * 3600 * 1000),
          },
        });
      }
      break;
    }
    case 'post-create': {
      await prisma.communityPost.create({
        data: {
          kind: str(payload.kind, 'treehole'),
          scope: str(payload.scope, 'campus'),
          campusId: str(payload.campusId, 'jiangning'),
          title: str(payload.title, '无标题'),
          content: str(payload.content),
          images: JSON.stringify(payload.images ?? []),
          tags: JSON.stringify(payload.tags ?? []),
          authorId: 'user_student_1',
          authorName: '海宝同学',
        },
      });
      break;
    }
    case 'market-create': {
      await prisma.marketItem.create({
        data: {
          kind: 'secondhand',
          campusId: str(payload.campusId, 'jiangning'),
          title: str(payload.title, '闲置好物'),
          price: num(payload.price, 0),
          originalPrice: payload.originalPrice === undefined ? null : num(payload.originalPrice),
          image: str(payload.image),
          description: str(payload.description),
          sellerId: 'user_student_1',
          sellerName: '海宝同学',
          building: '7号楼',
          tags: JSON.stringify(payload.tags ?? []),
        },
      });
      break;
    }
    case 'errand-create': {
      await prisma.errandOrder.create({
        data: {
          campusId: str(payload.campusId, 'jiangning'),
          title: str(payload.title, '跑腿需求'),
          detail: str(payload.detail),
          from: str(payload.from, '校内'),
          to: str(payload.to, '宿舍'),
          reward: num(payload.reward, 5),
          deadlineText: str(payload.deadlineText, '今天'),
          publisherId: 'user_student_1',
          publisherName: '海宝同学',
        },
      });
      break;
    }
    case 'proposal-create': {
      await prisma.proposalAndRepair.create({
        data: {
          kind: str(payload.kind, 'proposal'),
          campusId: str(payload.campusId, 'jiangning'),
          title: str(payload.title, '校园建议'),
          content: str(payload.content),
          location: str(payload.location),
          images: JSON.stringify(payload.images ?? []),
          authorName: '海宝同学',
          timeline: JSON.stringify([{ key: 'submit', label: '提交', done: true }]),
        },
      });
      break;
    }
    case 'shop-order':
    case 'welfare-redeem':
    case 'stamp-light':
    case 'reset': {
      await prisma.campusRecord.create({
        data: {
          kind: action === 'shop-order' ? 'shop_order' : action === 'welfare-redeem' ? 'welfare_redeem' : 'notification',
          payload: JSON.stringify(payload),
          campusId: 'jiangning',
          userId: 'user_student_1',
        },
      });
      break;
    }
    default: {
      await prisma.campusRecord.create({
        data: { kind: 'notification', payload: JSON.stringify({ action, payload }) },
      });
    }
  }
}

app.post('/api/mirror/:action', async (req, res) => {
  const action = req.params.action;
  const payload = ((req.body as { payload?: unknown })?.payload ?? {}) as Record<string, unknown>;
  try {
    await handleMirror(action, payload);
    res.json({ ok: true, action });
  } catch (err) {
    log('warn', 'mirror', `${action} 镜像失败`, String(err));
    res.json({ ok: false, action });
  }
});

const clientDist = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.json({ app: '水之子 ShuiZhiZi API', version: APP_VERSION, health: '/api/health' });
  });
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : String(err);
  log('error', 'express', `未捕获异常：${message}`, err instanceof Error ? err.stack : undefined);
  res.status(500).json({ ok: false, error: '服务器内部错误' });
};
app.use(errorHandler);

const server = app.listen(PORT, async () => {
  log('info', 'boot', `水之子后端已启动 http://127.0.0.1:${PORT}`, {
    version: APP_VERSION,
    build: APP_BUILD,
    aiConfigured: Boolean(process.env.AI_API_KEY),
    clientDist: fs.existsSync(clientDist),
  });
  try {
    await prisma.$queryRaw`SELECT 1`;
    log('info', 'db', 'SQLite 连接成功');
  } catch (err) {
    log('warn', 'db', 'SQLite 未初始化，请先执行 npm run db:reset', String(err));
  }
});

function shutdown(signal: string) {
  log('info', 'boot', `收到 ${signal}，正在优雅退出`);
  server.close(() => {
    prisma.$disconnect().finally(() => process.exit(0));
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
