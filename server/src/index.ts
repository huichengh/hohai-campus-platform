import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import type { ErrorRequestHandler } from 'express';
import { PrismaClient } from '@prisma/client';
import { queueSize } from './services/aiService';
import { log, requestLogger } from './lib/logger';
import { createIotRouter } from './routes/iot';
import { createAiRouter } from './routes/ai';
import { CAMPUS_META } from './shared/campusGeoConfig';

const APP_VERSION = '2.0.0';
const APP_BUILD = '2026.12.16';
const PORT = Number(process.env.PORT || 3001);
const prisma = new PrismaClient();
const startedAt = Date.now();

/** 正式线上站点：仅精确放行该域名，不再按 traesite.cn 泛域名通配 */
const OFFICIAL_ORIGINS = ['https://37pms3s6i2haf6i4foa.traesite.cn'];

const app = express();
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

function originAllowed(origin?: string): boolean {
  if (!origin) return true;
  if (ALLOWED_ORIGINS.includes(origin) || OFFICIAL_ORIGINS.includes(origin)) return true;
  try {
    const url = new URL(origin);
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return true;
  } catch {
    /* 非法 Origin 直接拒绝 */
  }
  return false;
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, originAllowed(origin));
    },
  }),
);
app.use(express.json({ limit: '10mb' }));
app.use(requestLogger());
app.use('/api/iot', createIotRouter(prisma));
app.use('/api/ai', createAiRouter());

const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

app.get('/api/health', async (_req, res) => {
  try {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch (err) {
      log('warn', 'db', 'SQLite 未就绪', String(err));
    }
    res.json({
      ok: db,
      app: 'Howave',
      version: APP_VERSION,
      build: APP_BUILD,
      uptime: Math.round((Date.now() - startedAt) / 1000),
      db,
      aiConfigured: Boolean(process.env.AI_API_KEY),
      aiModel: process.env.AI_TEXT_MODEL || 'glm-4-flash',
      aiQueue: queueSize(),
      now: new Date().toISOString(),
    });
  } catch (err) {
    log('error', 'health', '健康检查失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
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
        version: '2.0.0',
        date: '2026-12-16',
        highlights: [
          '正式版安全加固：AI 接口强制来源校验与请求体上限，跨站盗用与超长请求一律拦截；单次模型超时收敛，主动取消立即生效',
          '服务端隐私加固：入校报备等敏感记录不再出现在公开记录接口与首屏预加载中，健康检查不再暴露本机路径',
          '拼车、出入校、班级群、宿舍公告、自习打卡与校招投递等操作统一云端归档；自助设备下单拦截游客与维护中设备',
        ],
      },
      {
        version: '1.9.3',
        date: '2026-12-15',
        highlights: ['拼车大厅三校区互通可见：拼车单默认查询全部校区并展示发起校区徽章，支持跨校占坑与发起人通知；校巴班次仍按当前校区联动'],
      },
      {
        version: '1.9.2',
        date: '2026-12-15',
        highlights: ['拼车大厅改为页内自由表单发布：出发地 / 目的地 / 日期时间 / 缺人数 / 备注，发布即置顶；占坑、满员标记与发布人取消闭环，CampusRecord 本地持久化并镜像后端'],
      },
      {
        version: '1.9.1',
        date: '2026-12-15',
        highlights: ['班级群三校区物理隔离与权限收敛，投票 / 接龙 / 群文件真实下载与多选上传，消息精准路由；IoT 在线先确认后扣券与全局完单，番茄钟跨页保活与余位提醒持久化；校巴真实时钟、集市与广场细节修复、河海金句随机轮播与死代码清理'],
      },
      {
        version: '1.9.0',
        date: '2026-12-15',
        highlights: ['九大模块升级：广场顶栏隐藏、自定义番茄钟、课表搜索与年月周、奥蓝直出 PDF 与表单推送、宿舍纯电费、社团打卡解锁认可、自定义匿名拦截、AI 多轮对话、班级群布局精简'],
      },
      {
        version: '1.8.0',
        date: '2026-12-15',
        highlights: ['手机壳 fixed 包含块修复悬浮按钮沉底，班级群顶部新增群文件 / 接龙 / 投票 / 作业协作栏，群文件内外严格隔离'],
      },
      {
        version: '1.7.9',
        date: '2026-12-15',
        highlights: ['真机排版四处修复，自习番茄钟与填数校准上线，积分成长值分离，新增常驻班级群'],
      },
      {
        version: '1.7.8',
        date: '2026-12-15',
        highlights: ['全站 6 大 AI 场景接入智谱免费大模型，问答自动注入三校区实时数据，线上免填 Key 可用'],
      },
      {
        version: '1.7.7',
        date: '2026-12-15',
        highlights: ['修复游客写操作与角色校区展示，补齐空教室审批、院级公告、班级群协作与浴室实况'],
      },
      {
        version: '1.7.6',
        date: '2026-12-15',
        highlights: ['海宝全部动态能力回归，互动地图新增伴游播报、一键换装与点亮印章欢呼'],
      },
      {
        version: '1.7.5',
        date: '2026-12-15',
        highlights: ['地图回归干净官方底图，三校区 9 大标志性地标印章上线，集齐解锁「三校区行走者」'],
      },
      {
        version: '1.7.4',
        date: '2026-12-14',
        highlights: ['互动地图推出 2.5D 微缩校园沙盘（v1.7.5 已移除，回归干净底图）'],
      },
      {
        version: '1.7.3',
        date: '2026-12-14',
        highlights: ['品牌命名规范校准：中文名「水之子」与英文名「Howave」双语并行'],
      },
      {
        version: '1.7.2',
        date: '2026-12-14',
        highlights: ['全新 Howave 品牌开机动画，一次播放、可跳过，并适配减少动态效果'],
      },
      {
        version: '1.7.1',
        date: '2026-12-14',
        highlights: [
          '三校区地图地标按真实建筑质心校准，服务端校区中心与前端完全一致',
          '新增双底图坐标纠偏，街景底图与校园标点零偏移',
        ],
      },
      {
        version: '1.7.0',
        date: '2026-12-14',
        highlights: [
          '班级群接龙收到确认、空教室借用申请与素拓学分进度统一复用现有记录结构',
          '安全守护、宿舍空机与取衣提醒、帖子置顶卡核销四类轻量闭环上线',
        ],
      },
      {
        version: '1.6.8',
        date: '2026-12-14',
        highlights: [
          '修复绩点口径：GPA 按 4.0 制学分加权，加权成绩改为百分制加权平均并按学期联动',
          '本地数据按当前用户隔离，游客只读；资料被下载时向上传者推送分成通知',
        ],
      },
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
          '河海福利商城三专区：杂志社联名文创、大牌学生特权、免费打印券 / 置顶卡 / 4 套海宝皮肤',
        ],
      },
      {
        version: '1.4.0',
        date: '2026-12-13',
        highlights: [
          'Leaflet 真实地理互动地图与三校区文化印章',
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
  try {
    const [users, canteens, dishes, posts, records] = await Promise.all([
      prisma.user.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.canteen.findMany({ orderBy: { name: 'asc' } }),
      prisma.dailyDish.findMany({ orderBy: { heat: 'desc' } }),
      prisma.communityPost.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
      /* 入校报备含访客姓名 / 车牌 / 凭证码，首屏预加载与 /api/records 一样脱敏过滤 */
      prisma.campusRecord.findMany({
        where: { kind: { not: 'gate_pass' } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    res.json({ ok: true, campus: CAMPUS_META, users, canteens, dishes, posts, records });
  } catch (err) {
    log('error', 'bootstrap', '启动数据加载失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
});

app.get('/api/users', async (_req, res) => {
  try {
    res.json({ ok: true, users: await prisma.user.findMany({ orderBy: { createdAt: 'asc' } }) });
  } catch (err) {
    log('error', 'users', '用户列表查询失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
});

app.get('/api/canteens', async (req, res) => {
  try {
    const campusId = str(req.query.campusId);
    res.json({
      ok: true,
      canteens: await prisma.canteen.findMany({
        where: campusId ? { campusId } : undefined,
        orderBy: { name: 'asc' },
      }),
    });
  } catch (err) {
    log('error', 'canteens', '食堂列表查询失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
});

app.get('/api/dishes', async (req, res) => {
  try {
    const campusId = str(req.query.campusId);
    res.json({
      ok: true,
      dishes: await prisma.dailyDish.findMany({
        where: campusId ? { campusId } : undefined,
        orderBy: { heat: 'desc' },
      }),
    });
  } catch (err) {
    log('error', 'dishes', '菜牌查询失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
});

app.get('/api/records', async (req, res) => {
  try {
    const kind = str(req.query.kind);
    const campusId = str(req.query.campusId);
    /* 入校报备包含访客姓名 / 车牌 / 凭证码，公开记录接口一律脱敏过滤 */
    if (kind === 'gate_pass') {
      res.json({ ok: true, records: [] });
      return;
    }
    res.json({
      ok: true,
      records: await prisma.campusRecord.findMany({
        where: { ...(kind ? { kind } : { kind: { not: 'gate_pass' } }), ...(campusId ? { campusId } : {}) },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    });
  } catch (err) {
    log('error', 'records', '记录查询失败', String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
  }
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

/** 镜像白名单：前端 dataService 明确声明过的 action，未知 action 一律拒绝 */
const MIRROR_ACTIONS = new Set([
  'crowding',
  'dish-status',
  'dish-push',
  'dish-publish',
  'dish-subscribe',
  'device-status',
  'dorm-notice',
  'repair-advance',
  'iot-order',
  'iot-complete',
  'post-create',
  'partner-join',
  'lostfound-claim',
  'club-signup',
  'club-checkin',
  'club-vote',
  'market-create',
  'market-message',
  'market-order',
  'shop-order',
  'errand-create',
  'errand-take',
  'errand-delivering',
  'errand-complete',
  'proposal-create',
  'proposal-support',
  'course-claim',
  'course-advice',
  'course-guide',
  'carpool-create',
  'carpool-join',
  'carpool-cancel',
  'study-checkin',
  'study-calibrate',
  'study-focus',
  'job-apply',
  'career-join',
  'gate-pass',
  'gate-pass-approve',
  'class-group-confirm',
  'class-notice',
  'class-vote-create',
  'class-relay-create',
  'class-file-upload',
  'aolan-room',
  'aolan-form',
  'aolan-review',
  'campus-notice',
  'top-card',
  'welfare-redeem',
  'stamp-light',
  'reset',
]);

/** 镜像动作 → 归档类型：无独立表结构的业务动作统一落到 CampusRecord */
const MIRROR_RECORD_KINDS: Record<string, string> = {
  'carpool-create': 'carpool',
  'carpool-join': 'carpool',
  'carpool-cancel': 'carpool',
  'gate-pass': 'gate_pass',
  'gate-pass-approve': 'gate_pass',
  'dorm-notice': 'dorm_notice',
  'repair-advance': 'repair',
  'aolan-room': 'aolan_room',
  'aolan-form': 'aolan_form',
  'aolan-review': 'aolan_review',
  'class-group-confirm': 'class_group',
  'class-notice': 'class_notice',
  'class-vote-create': 'class_vote',
  'class-relay-create': 'class_relay',
  'class-file-upload': 'class_file',
  'study-checkin': 'study_checkin',
  'study-calibrate': 'study_calibrate',
  'study-focus': 'study_focus',
  'career-join': 'career_join',
  'job-apply': 'job_apply',
  'campus-notice': 'campus_notice',
};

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
        /* 仅后勤可改价与状态；学生晒图只更新图片，防止镜像绕过价格保护 */
        const isStaff = str(payload.role) === 'staff';
        await prisma.dailyDish.update({
          where: { id: exists.id },
          data: isStaff
            ? { image: str(payload.image, exists.image), price: num(payload.price, exists.price), status: 'fresh' }
            : { image: str(payload.image, exists.image) },
        });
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
            publishedBy: str(payload.userId, 'user_student_1'),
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
          authorId: str(payload.userId, 'user_student_1'),
          authorName: str(payload.userName, '海宝同学'),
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
          sellerId: str(payload.userId, 'user_student_1'),
          sellerName: str(payload.userName, '海宝同学'),
          building: str(payload.building, '7号楼'),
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
          publisherId: str(payload.userId, 'user_student_1'),
          publisherName: str(payload.userName, '海宝同学'),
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
          authorName: str(payload.userName, '海宝同学'),
          timeline: JSON.stringify([{ key: 'submit', label: '提交', done: true }]),
        },
      });
      break;
    }
    case 'shop-order':
    case 'welfare-redeem':
    case 'stamp-light': {
      await prisma.campusRecord.create({
        data: {
          kind: action === 'shop-order' ? 'shop_order' : action === 'welfare-redeem' ? 'welfare_redeem' : 'notification',
          payload: JSON.stringify(payload),
          campusId: str(payload.campusId, 'jiangning'),
          userId: str(payload.userId, 'user_student_1'),
        },
      });
      break;
    }
    case 'device-status': {
      const deviceId = str(payload.deviceId);
      if (!deviceId) break;
      await prisma.campusRecord.create({
        data: {
          kind: 'device_status',
          campusId: str(payload.campusId, 'jiangning'),
          userId: str(payload.userId, 'user_student_1'),
          payload: JSON.stringify({ deviceId, status: str(payload.status, 'online') }),
        },
      });
      break;
    }
    case 'reset': {
      const userId = str(payload.userId);
      if (!userId) break;
      await prisma.campusRecord.deleteMany({ where: { userId } });
      break;
    }
    default: {
      /* 其余白名单动作（拼车 / 出入校 / 班级群 / 宿舍公告 / 自习 / 校招等）统一归档，不再静默丢弃 */
      const kind = MIRROR_RECORD_KINDS[action] ?? action.replace(/-/g, '_');
      await prisma.campusRecord.create({
        data: {
          kind,
          campusId: str(payload.campusId) || null,
          userId: str(payload.userId) || null,
          payload: JSON.stringify(payload),
        },
      });
      break;
    }
  }
}

app.post('/api/mirror/:action', async (req, res) => {
  const action = req.params.action;
  if (!MIRROR_ACTIONS.has(action)) {
    res.status(400).json({ ok: false, error: 'unknown mirror action' });
    return;
  }
  try {
    const body = (req.body ?? {}) as { payload?: unknown; userId?: unknown; userName?: unknown };
    const rawPayload = (body.payload ?? {}) as Record<string, unknown>;
    const userId = str(body.userId, str(rawPayload.userId));
    if (userId && userId !== 'guest') {
      const exists = await prisma.user.findUnique({ where: { id: userId } });
      if (!exists) {
        res.status(400).json({ ok: false, error: 'invalid userId' });
        return;
      }
    }
    const payload: Record<string, unknown> = {
      ...rawPayload,
      userId,
      userName: str(body.userName, str(rawPayload.userName)),
    };
    await handleMirror(action, payload);
    res.json({ ok: true, action });
  } catch (err) {
    log('error', 'mirror', `${action} 镜像失败`, String(err));
    res.status(500).json({ ok: false, message: '服务暂时不可用' });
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
    res.json({ app: 'Howave API', version: APP_VERSION, health: '/api/health' });
  });
}

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const message = err instanceof Error ? err.message : String(err);
  log('error', 'express', `未捕获异常：${message}`, err instanceof Error ? err.stack : undefined);
  res.status(500).json({ ok: false, message: '服务暂时不可用', error: '服务器内部错误' });
};
app.use(errorHandler);

const server = app.listen(PORT, async () => {
  log('info', 'boot', `水之子（Howave）后端已启动 http://127.0.0.1:${PORT}`, {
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
