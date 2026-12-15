/**
 * 全站唯一数据访问层：localStorage 秒开 + 离线可用 + 在线静默镜像。
 * 所有页面禁止直接操作 localStorage，统一经由本文件。
 */

import { mutate, readDb, resetDb, persist, createIotOrder, updateIotOrder, isQuotaError } from './localDb';
import { getConnectionMode, mirror } from './api';
import { logger } from './logger';
import { CAMPUS_NAME, isToday, localToday, startOfToday, uid } from '../shared/utils';
import { MAX_DAILY_POINTS, REPORT_COOLDOWN_MIN, SLOT_TIMES, DORM_NOTICE_META, WEEKDAYS } from '../shared/constants';
import { addDays, formatIsoDate, mondayOf, weekInfoOfMonday } from '../shared/calendar';
import { triggerResourceDownload } from '../shared/fileDownload';
import { CAMPUS_GEO, STAMPS } from '../shared/campusGeoConfig';
import { getLibrarySeats } from '../shared/liveData';
import { IOT_DEVICE_CATALOG } from '../shared/seedData';
import type { LocalDb, UserAssets } from '../shared/seedData';
import type {
  AolanReq,
  AppNotification,
  AttachmentItem,
  CampusId,
  CampusRecord,
  Canteen,
  CareerItem,
  Club,
  CommunityPost,
  Course,
  CrowdingLevel,
  DailyDish,
  DeviceStatus,
  DishStatus,
  DormInfo,
  DormNotice,
  DormNoticeType,
  ErrandOrder,
  GatePass,
  GradeItem,
  IotOrder,
  MarketItem,
  PointLog,
  PostKind,
  ProposalAndRepair,
  RecordKind,
  ResourceItem,
  RoleId,
  SearchHit,
  SessionRole,
  StaffStats,
  TimetableSlot,
  User,
  VisitType,
  WelfareItem,
} from '../shared/types';

export interface Achievement {
  id: string;
  title: string;
  desc: string;
  points: number;
}

export interface ActionResult {
  ok: boolean;
  message: string;
  points?: number;
  achievement?: Achievement;
}

export const ACHIEVEMENTS: Achievement[] = [
  { id: 'canteen_saver', title: '干饭避坑救星', desc: '首次上报食堂拥挤度，帮同学省下排队时间', points: 5 },
  { id: 'dish_radar', title: '菜牌情报官', desc: '首次上报自选菜牌状态，让信息跑在队伍前面', points: 5 },
  { id: 'dish_scout', title: '新菜首播员', desc: '拍图上新一道菜，成为同学们的眼睛', points: 10 },
  { id: 'stamp_master', title: '三校区行走者', desc: '集齐三校区全部 9 枚标志性地标印章', points: 30 },
  { id: 'proposal_partner', title: '金点子合伙人', desc: '首次为校园共创提案联名附议', points: 5 },
  { id: 'career_linker', title: '课表规划师', desc: '首次把宣讲会写入自己的课表', points: 5 },
];

export const ACHIEVEMENT_MAP: Record<string, Achievement> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
);

/* ------------------------------ 基础读取 ------------------------------ */

let cooldownBypassUntil = 0;

export const QUOTA_ERROR_MESSAGE = '浏览器存储空间已满，可到「我的」清理或恢复初始数据后重试';

/** 按账号读取印章 / 成就 / 皮肤，游客返回空资产 */
function readAssets(db: LocalDb, userId: string): UserAssets {
  return db.userAssets?.[userId] ?? { stamps: [], achievements: [], skins: [0] };
}

/** 按账号写入资产，首次访问自动创建默认资产 */
function assetsOf(db: LocalDb, userId: string): UserAssets {
  if (!db.userAssets) db.userAssets = {};
  if (!db.userAssets[userId]) db.userAssets[userId] = { stamps: [], achievements: [], skins: [0] };
  const assets = db.userAssets[userId];
  if (!assets.skins.includes(0)) assets.skins.unshift(0);
  return assets;
}

function quotaFail(): ActionResult {
  return { ok: false, message: QUOTA_ERROR_MESSAGE };
}

/** 执行事务：配额溢出时返回 false，由业务层转为温和提示 */
function runMutation(mutator: (db: LocalDb) => void): boolean {
  try {
    mutate(mutator);
    return true;
  } catch (err) {
    if (isQuotaError(err)) {
      logger.warn('db', QUOTA_ERROR_MESSAGE);
      return false;
    }
    throw err;
  }
}

function cooldownBypassed(): boolean {
  return Date.now() < cooldownBypassUntil;
}

/** 评委演示微按钮：临时跳过上报冷却（不影响积分与每日上限） */
export function judgeResetCooldown(): string {
  cooldownBypassUntil = Date.now() + 10 * 60 * 1000;
  logger.warn('canteen', '评委模式：上报冷却已临时重置 10 分钟');
  return '演示冷却已重置 10 分钟，可立即再次上报（积分上限仍生效）';
}

export function getSession() {
  return readDb().session;
}

export function currentUser(): User {
  const db = readDb();
  if (db.session.role === 'guest') return GUEST_USER;
  return db.users.find((u) => u.id === db.session.userId) ?? db.users[0];
}

/** 未认证浏览态的合成用户，不写入 11 表，也不属于三端身份 */
const GUEST_USER: User = {
  id: 'guest',
  name: '访客',
  role: 'student',
  homeCampusId: 'jiangning',
  dormBuilding: '—',
  studentNo: '—',
  college: '未认证 · 仅供浏览',
  avatarSkin: 0,
  createdAt: new Date().toISOString(),
};

export function currentRole(): SessionRole {
  return readDb().session.role;
}

/** 未认证浏览态判定：会话角色为 guest（不参与三端 User.role） */
export function isGuest(): boolean {
  return readDb().session.role === 'guest';
}

export function getViewedCampus(): CampusId {
  // 浏览校区默认江宁，与用户常驻宿舍解耦，首屏不触发 GPS 授权
  return readDb().session.viewedCampusId ?? 'jiangning';
}

export function setViewedCampus(campusId: CampusId | null) {
  mutate((db) => {
    db.session.viewedCampusId = campusId;
  });
}

export function setRole(role: SessionRole) {
  const map: Record<RoleId, string> = {
    student: 'user_student_1',
    staff: 'user_staff_1',
    teacher: 'user_teacher_1',
  };
  mutate((db) => {
    db.session.role = role;
    db.session.userId = role === 'guest' ? 'guest' : map[role];
  });
  logger.info('auth', `身份切换为 ${role}`);
}

export function getPoints(userId = currentUser().id): number {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId)
    .reduce((sum, p) => sum + p.amount, 0);
}

/** 成长值：仅累计正向获取分值，兑换 / 下载等消费绝不扣减 */
export function getGrowthPoints(userId = currentUser().id): number {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId && p.amount > 0)
    .reduce((sum, p) => sum + p.amount, 0);
}

export function getTodayPoints(userId = currentUser().id): number {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId && isToday(p.createdAt) && p.amount > 0)
    .reduce((sum, p) => sum + p.amount, 0);
}

function pushNotification(
  db: ReturnType<typeof readDb>,
  userId: string,
  title: string,
  body: string,
  kind: AppNotification['kind'],
  refId?: string,
  route?: string,
) {
  db.notifications.unshift({
    id: uid('n'),
    userId,
    title,
    body,
    kind,
    refId,
    route,
    read: false,
    createdAt: new Date().toISOString(),
  });
}

interface AwardResult {
  ok: boolean;
  awarded: number;
  capped: boolean;
  message: string;
  total: number;
}

function award(
  db: ReturnType<typeof readDb>,
  opts: {
    userId: string;
    amount: number;
    reason: string;
    kind: PointLog['kind'];
    refId?: string;
    campusId?: CampusId;
    enforceCap?: boolean;
  },
): AwardResult {
  const userId = opts.userId;
  const today = db.pointLogs
    .filter((p) => p.userId === userId && isToday(p.createdAt) && p.amount > 0)
    .reduce((s, p) => s + p.amount, 0);
  const total = db.pointLogs.filter((p) => p.userId === userId).reduce((s, p) => s + p.amount, 0);

  let amount = opts.amount;
  let capped = false;
  if (opts.enforceCap && amount > 0) {
    const remain = Math.max(0, MAX_DAILY_POINTS - today);
    if (remain <= 0) {
      return {
        ok: true,
        awarded: 0,
        capped: true,
        message: `感谢上报，今日浪花已达 ${MAX_DAILY_POINTS} 分上限（本次不计分）`,
        total,
      };
    }
    if (amount > remain) {
      amount = remain;
      capped = true;
    }
  }

  if (amount !== 0) {
    db.pointLogs.unshift({
      id: uid('p'),
      userId,
      amount,
      reason: opts.reason,
      kind: opts.kind,
      refId: opts.refId,
      campusId: opts.campusId,
      createdAt: new Date().toISOString(),
    });
  }

  return {
    ok: true,
    awarded: amount,
    capped,
    message:
      amount > 0
        ? capped
          ? `浪花 +${amount}（已达今日 ${MAX_DAILY_POINTS} 分上限）`
          : `浪花 +${amount}`
        : amount < 0
          ? '积分已扣除'
          : '本次不计分',
    total: total + amount,
  };
}

function unlock(db: ReturnType<typeof readDb>, userId: string, achievementId: string): Achievement | undefined {
  const assets = assetsOf(db, userId);
  if (assets.achievements.includes(achievementId)) return undefined;
  const ach = ACHIEVEMENT_MAP[achievementId];
  if (!ach) return undefined;
  assets.achievements.push(achievementId);
  /* 首次解锁立即真实入账，里程碑奖励不受每日众包上限限制 */
  award(db, {
    userId,
    amount: ach.points,
    reason: `解锁成就「${ach.title}」`,
    kind: 'system',
    refId: ach.id,
  });
  return ach;
}

export function listAchievements() {
  const db = readDb();
  if (isGuest()) return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: false }));
  const assets = readAssets(db, currentUser().id);
  return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: assets.achievements.includes(a.id) }));
}

/* ------------------------------ 食堂与菜牌 ------------------------------ */

export function listCanteens(campusId: CampusId): Canteen[] {
  return readDb().canteens.filter((c) => c.campusId === campusId);
}

export function reportCrowding(canteenId: string, level: CrowdingLevel): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '游客身份暂不能上报，请先完成认证' };
  const db = readDb();
  const last = db.pointLogs.find(
    (p) => p.userId === user.id && p.kind === 'report' && p.refId === canteenId,
  );
  if (last && !cooldownBypassed()) {
    const elapsedMin = (Date.now() - new Date(last.createdAt).getTime()) / 60000;
    if (elapsedMin < 10) {
      return {
        ok: false,
        message: `同一食堂 10 分钟内只能上报一次，还需等待 ${Math.ceil(10 - elapsedMin)} 分钟`,
      };
    }
  }
  let result: ActionResult = { ok: false, message: '上报失败' };
  const saved = runMutation((d) => {
    const canteen = d.canteens.find((c) => c.id === canteenId);
    if (!canteen) return;
    canteen.crowding = level;
    canteen.updatedAt = new Date().toISOString();
    canteen.aiSeats = Math.round(canteen.totalSeats * (level === 'free' ? 0.64 : level === 'medium' ? 0.38 : 0.1));
    const earned = award(d, {
      userId: user.id,
      amount: 5,
      reason: `上报「${canteen.name}」拥挤度：${level === 'free' ? '畅通' : level === 'medium' ? '适中' : '爆满'}`,
      kind: 'report',
      refId: canteenId,
      campusId: canteen.campusId,
      enforceCap: true,
    });
    result = {
      ok: true,
      message:
        earned.awarded > 0 ? `感谢上报，已同步给本校区同学 · ${earned.message}` : earned.message,
      points: earned.awarded,
    };
    const ach = unlock(d, user.id, 'canteen_saver');
    if (ach) {
      result.achievement = ach;
      pushNotification(d, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
  });
  if (!saved) return quotaFail();
  mirror('crowding', { canteenId, level });
  logger.info('canteen', `拥挤度上报 ${canteenId} → ${level}`);
  return result;
}

export function listDishes(campusId: CampusId, canteenId?: string): DailyDish[] {
  const db = readDb();
  const now = Date.now();
  return db.dishes
    .filter((d) => d.campusId === campusId && (!canteenId || d.canteenId === canteenId))
    .sort((a, b) => {
      const aBoost = a.boostUntil && new Date(a.boostUntil).getTime() > now ? 1 : 0;
      const bBoost = b.boostUntil && new Date(b.boostUntil).getTime() > now ? 1 : 0;
      if (aBoost !== bBoost) return bBoost - aBoost;
      return b.heat - a.heat;
    });
}

export function reportDishStatus(dishId: string, status: DishStatus): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '游客身份暂不能上报' };
  const db = readDb();
  const dish = db.dishes.find((d) => d.id === dishId);
  if (!dish) return { ok: false, message: '菜品不存在' };
  const last = db.pointLogs.find(
    (p) => p.userId === user.id && p.kind === 'report' && p.refId === dishId,
  );
  if (last && !cooldownBypassed()) {
    const elapsed = (Date.now() - new Date(last.createdAt).getTime()) / 60000;
    if (elapsed < REPORT_COOLDOWN_MIN) {
      return {
        ok: false,
        message: `同一菜品 ${REPORT_COOLDOWN_MIN} 分钟内只能上报一次，还需等待 ${Math.ceil(REPORT_COOLDOWN_MIN - elapsed)} 分钟`,
      };
    }
  }
  const labels: Record<DishStatus, string> = {
    fresh: '刚出锅',
    low: '余量告急',
    soldout: '已售罄',
    enough: '供应充足',
  };
  let result: ActionResult = { ok: false, message: '上报失败' };
  const saved = runMutation((d) => {
    const target = d.dishes.find((x) => x.id === dishId);
    if (!target) return;
    target.status = status;
    target.updatedAt = new Date().toISOString();
    target.heat += 2;
    const earned = award(d, {
      userId: user.id,
      amount: 5,
      reason: `上报「${target.name}」状态：${labels[status]}`,
      kind: 'report',
      refId: dishId,
      campusId: target.campusId,
      enforceCap: true,
    });
    result = {
      ok: true,
      message:
        earned.awarded > 0
          ? `已更新为「${labels[status]}」，${earned.message}`
          : `已更新为「${labels[status]}」，${earned.message}`,
      points: earned.awarded,
    };
    const ach = unlock(d, user.id, 'dish_radar');
    if (ach) {
      result.achievement = ach;
      pushNotification(d, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
  });
  if (!saved) return quotaFail();
  mirror('dish-status', { dishId, status });
  return result;
}

export function publishDish(input: {
  canteenId: string;
  name: string;
  category: DailyDish['category'];
  price: number;
  image: string;
}): ActionResult & { dish?: DailyDish } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '游客身份暂不能上新' };
  if (!input.image.trim()) {
    return { ok: false, message: '上新必须附带菜品实拍图，请拍照或选择示例菜图' };
  }
  const db = readDb();
  const canteen = db.canteens.find((c) => c.id === input.canteenId);
  if (!canteen) return { ok: false, message: '食堂不存在' };
  const existing = db.dishes.find(
    (d) => d.canteenId === input.canteenId && d.name.trim() === input.name.trim(),
  );
  const lastPublish = existing
    ? db.pointLogs.find((p) => p.kind === 'publish' && p.refId === existing.id)
    : undefined;
  const inCooldown = Boolean(
    lastPublish && Date.now() - new Date(lastPublish.createdAt).getTime() < REPORT_COOLDOWN_MIN * 60000,
  );
  let outcome: ActionResult & { dish?: DailyDish } = { ok: false, message: '上新失败' };
  const saved = runMutation((d) => {
    const now = new Date().toISOString();
    let dish: DailyDish;
    let points = 0;
    let reason = '';
    const isStaff = user.role === 'staff';
    if (existing) {
      dish = d.dishes.find((x) => x.id === existing.id)!;
      /* 学生端补充实拍图只刷新图片与热度，不改食堂定价与上下架状态 */
      dish.image = input.image || dish.image;
      dish.updatedAt = now;
      dish.heat += 6;
      dish.boostUntil = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
      if (isStaff) {
        dish.price = input.price;
        dish.status = 'fresh';
        reason = `后勤更新「${input.name}」价格与状态`;
      } else if (!inCooldown) {
        points = 10;
        reason = `补充实拍图「${input.name}」`;
      }
    } else {
      dish = {
        id: uid('d'),
        canteenId: input.canteenId,
        campusId: canteen.campusId,
        name: input.name,
        category: input.category,
        price: input.price,
        status: 'fresh',
        image: input.image,
        publishedBy: user.id,
        subscribers: [],
        heat: 70,
        pushedAt: now,
        boostUntil: new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString(),
        createdAt: now,
        updatedAt: now,
      };
      d.dishes.unshift(dish);
      points = 20;
      reason = `首播上新「${input.name}」`;
    }
    const earned =
      points > 0
        ? award(d, {
            userId: user.id,
            amount: points,
            reason,
            kind: 'publish',
            refId: dish.id,
            campusId: canteen.campusId,
            enforceCap: true,
          })
        : undefined;
    outcome = {
      ok: true,
      message: existing
        ? points > 0
          ? `「${dish.name}」实拍图已更新，${earned?.message}`
          : inCooldown && !isStaff
            ? `「${dish.name}」实拍图已更新，${REPORT_COOLDOWN_MIN} 分钟内重复补充不重复计分`
            : `「${dish.name}」已更新，${earned?.message ?? '后勤价格与状态已同步'}`
        : `「${dish.name}」已上架，${earned?.message ?? ''}`,
      points: earned?.awarded ?? 0,
      dish,
    };
    if (!existing) {
      const ach = unlock(d, user.id, 'dish_scout');
      if (ach) outcome.achievement = ach;
    }
  });
  if (!saved) return quotaFail();
  mirror('dish-publish', { ...input, role: user.role });
  logger.info('canteen', `菜品上新 ${input.name} @ ${canteen.name}`);
  return outcome;
}

export function toggleDishSubscription(dishId: string): { ok: boolean; subscribed: boolean; message: string } {
  const user = currentUser();
  if (isGuest()) return { ok: false, subscribed: false, message: '登录后可订阅本命菜' };
  let subscribed = false;
  mutate((db) => {
    const dish = db.dishes.find((d) => d.id === dishId);
    if (!dish) return;
    if (dish.subscribers.includes(user.id)) {
      dish.subscribers = dish.subscribers.filter((x) => x !== user.id);
      subscribed = false;
    } else {
      dish.subscribers.push(user.id);
      subscribed = true;
      pushNotification(db, user.id, `已订阅本命菜「${dish.name}」`, '阿姨上新或推送热菜时，会第一时间定向通知你。', 'dish', dish.id);
    }
  });
  mirror('dish-subscribe', { dishId, userId: user.id, subscribed });
  return {
    ok: true,
    subscribed,
    message: subscribed ? '已订阅，本命菜上新会定向提醒你' : '已取消订阅',
  };
}

export function pushDish(dishId: string): { ok: boolean; message: string; count: number } {
  const user = currentUser();
  if (isGuest() || user.role !== 'staff') {
    return { ok: false, message: '请切换到后勤服务端（后勤王师傅）后再推送热菜', count: 0 };
  }
  let count = 0;
  let dishName = '';
  let found = false;
  mutate((db) => {
    const dish = db.dishes.find((d) => d.id === dishId);
    if (!dish) return;
    found = true;
    dishName = dish.name;
    dish.status = 'fresh';
    dish.pushedAt = new Date().toISOString();
    dish.boostUntil = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
    dish.heat += 12;
    dish.updatedAt = new Date().toISOString();
    const canteen = db.canteens.find((c) => c.id === dish.canteenId);
    dish.subscribers.forEach((sid) => {
      pushNotification(
        db,
        sid,
        `你的本命菜「${dish.name}」刚出锅`,
        `${user.name}在${canteen?.name ?? '食堂'}准点上新，余量充足，建议尽快到窗口。`,
        'dish',
        dish.id,
      );
      count += 1;
    });
  });
  if (!found) return { ok: false, message: '菜品不存在或已下架，无法推送', count: 0 };
  mirror('dish-push', { dishId });
  logger.info('canteen', `推送热菜 ${dishName}，定向通知 ${count} 人`);
  return {
    ok: true,
    message: count > 0 ? `「${dishName}」已置顶推荐，并向 ${count} 位订阅同学发送定向通知` : `「${dishName}」已置顶推荐，暂无订阅同学`,
    count,
  };
}

export function listSubscriptions(): DailyDish[] {
  const user = currentUser();
  return readDb().dishes.filter((d) => d.subscribers.includes(user.id));
}

export function recommendDish(campusId: CampusId): DailyDish | undefined {
  const dishes = listDishes(campusId).filter((d) => d.status !== 'soldout');
  if (!dishes.length) return undefined;
  return dishes[Math.floor(Math.random() * Math.min(5, dishes.length))];
}

/* ------------------------------ 后勤服务工作台 ------------------------------ */

/** 后勤端：勾选上架 / 下架今日自选菜牌 */
export function setDishOnShelf(dishId: string, on: boolean): ActionResult {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '请切换到后勤服务端操作菜牌' };
  let name = '';
  mutate((db) => {
    const dish = db.dishes.find((d) => d.id === dishId);
    if (!dish) return;
    name = dish.name;
    dish.status = on ? 'fresh' : 'soldout';
    dish.updatedAt = new Date().toISOString();
  });
  if (!name) return { ok: false, message: '菜品不存在' };
  logger.info('canteen', `${on ? '上架' : '下架'}菜牌 ${name}`);
  return { ok: true, message: on ? `「${name}」已上架今日自选菜牌` : `「${name}」已从今日菜牌下架` };
}

export function listDevices(campusId: CampusId): DeviceStatus[] {
  const db = readDb();
  const now = Date.now();
  /* 物理占用：任何用户未结束的 running 订单都会占用设备 */
  const running = db.records
    .filter((r) => r.kind === 'iot_order' && r.campusId === campusId)
    .map((r) => r.payload as unknown as IotOrder)
    .filter((o) => o && o.status === 'running' && o.endsAt && new Date(o.endsAt).getTime() > now);
  return IOT_DEVICE_CATALOG[campusId].map((device) => {
    const record = db.records.find(
      (r) => r.kind === 'device_status' && r.campusId === campusId && r.payload.deviceId === device.id,
    );
    const status = record?.payload.status === 'maintain' ? 'maintain' : 'online';
    const active = running
      .filter((o) => o.deviceId === device.id)
      .sort((a, b) => (b.endsAt ?? '').localeCompare(a.endsAt ?? ''))[0];
    return {
      ...device,
      status,
      updatedAt: record ? record.createdAt : '',
      occupiedUntil: active?.endsAt,
    };
  });
}

export function setDeviceStatus(deviceId: string, status: 'online' | 'maintain'): ActionResult {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '请切换到后勤服务端管理自助设备' };
  const campusId = getViewedCampus();
  const device = IOT_DEVICE_CATALOG[campusId].find((d) => d.id === deviceId);
  if (!device) return { ok: false, message: '设备不存在' };
  mutate((db) => {
    const record = db.records.find(
      (r) => r.kind === 'device_status' && r.campusId === campusId && r.payload.deviceId === deviceId,
    );
    if (record) {
      record.payload = { deviceId, status, updatedAt: new Date().toISOString() };
      record.createdAt = new Date().toISOString();
      return;
    }
    db.records.unshift({
      id: uid('rec'),
      kind: 'device_status',
      campusId,
      userId: user.id,
      payload: { deviceId, status, updatedAt: new Date().toISOString() },
      createdAt: new Date().toISOString(),
    });
  });
  mirror('device-status', { deviceId, status });
  logger.info('device', `${device.name}（${device.building}）状态切换为 ${status}`);
  return { ok: true, message: `「${device.name} · ${device.building}」已标记为${status === 'online' ? '在线可用' : '维护中'}` };
}

export function listDormNotices(campusId: CampusId, building?: string): DormNotice[] {
  return readDb()
    .records.filter((r) => r.kind === 'dorm_notice' && r.campusId === campusId)
    .map((r) => ({
      recordId: r.id,
      campusId,
      building: String(r.payload.building ?? '全校区宿舍'),
      type: (r.payload.type ?? 'care') as DormNoticeType,
      title: String(r.payload.title ?? '宿管公告'),
      content: String(r.payload.content ?? ''),
      urgent: Boolean(r.payload.urgent),
      createdAt: r.createdAt,
    }))
    .filter((n) => !building || n.building === '全校区宿舍' || n.building === building)
    .sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.createdAt.localeCompare(a.createdAt));
}

export function publishDormNotice(input: {
  campusId: CampusId;
  building: string;
  type: DormNoticeType;
  title: string;
  content: string;
  urgent: boolean;
}): { ok: boolean; message: string; count: number } {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '请切换到后勤服务端后再发布宿管公告', count: 0 };
  const title = input.title.trim();
  const content = input.content.trim();
  if (!title || !content) return { ok: false, message: '请填写公告标题与正文', count: 0 };
  let count = 0;
  let recordId = '';
  mutate((db) => {
    recordId = uid('rec');
    db.records.unshift({
      id: recordId,
      kind: 'dorm_notice',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        building: input.building,
        type: input.type,
        title,
        content,
        urgent: input.urgent,
      },
      createdAt: new Date().toISOString(),
    });
    db.users
      .filter(
        (u) =>
          u.role === 'student' &&
          u.homeCampusId === input.campusId &&
          (input.building === '全校区宿舍' || u.dormBuilding === input.building),
      )
      .forEach((u) => {
        pushNotification(
          db,
          u.id,
          `${input.urgent ? '【紧急】' : ''}【${DORM_NOTICE_META[input.type].label}】${title}`,
          `${input.building} · ${content}`,
          'dorm',
          recordId,
        );
        count += 1;
      });
  });
  mirror('dorm-notice', input);
  logger.info('dorm', `发布宿管公告「${title}」→ ${input.campusId}/${input.building}，定向通知 ${count} 人`);
  return {
    ok: true,
    message: count > 0 ? `公告已发布，已定向推送 ${count} 位${input.building}同学` : '公告已发布，当前楼栋暂无在校学生',
    count,
  };
}

const REPAIR_PRIORITY: Record<ProposalAndRepair['status'], number> = {
  submitted: 0,
  reviewing: 1,
  processing: 2,
  done: 3,
};

export function listCampusRepairs(campusId: CampusId): ProposalAndRepair[] {
  return readDb()
    .proposals.filter((p) => p.kind === 'repair' && p.campusId === campusId)
    .sort(
      (a, b) =>
        REPAIR_PRIORITY[a.status] - REPAIR_PRIORITY[b.status] || b.createdAt.localeCompare(a.createdAt),
    );
}

/** 后勤端：接单维修 → 标记已完工，自动回推通知给报修同学 */
export function advanceRepair(repairId: string): { ok: boolean; message: string; count: number } {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '请切换到后勤服务端处理报修工单', count: 0 };
  let next: 'processing' | 'done' | null = null;
  let title = '';
  let count = 0;
  mutate((db) => {
    const item = db.proposals.find((p) => p.id === repairId);
    if (!item || item.kind !== 'repair') return;
    if (item.status === 'done') return;
    const target: 'processing' | 'done' = item.status === 'processing' ? 'done' : 'processing';
    next = target;
    title = item.title;
    item.status = target;
    item.deptReply =
      next === 'processing' ? '维修师傅已接单，正在上门处理。' : '已完成维修并验收，感谢你的反馈。';
    item.timeline = item.timeline.map((step) => {
      if (next === 'processing' && (step.key === 'review' || step.key === 'process')) {
        return { ...step, done: true, time: step.time ?? '刚刚' };
      }
      if (next === 'done' && step.key === 'done') {
        return { ...step, done: true, time: '刚刚' };
      }
      return step;
    });
    const byName = db.users.filter((u) => u.role === 'student' && u.name === item.authorName);
    const targets = byName.length
      ? byName
      : db.users.filter((u) => u.role === 'student' && u.homeCampusId === item.campusId);
    targets.forEach((u) => {
      pushNotification(
        db,
        u.id,
        next === 'processing' ? '维修师傅已接单' : '报修已完工 · 请验收',
        `${item.title} · ${item.location}`,
        'proposal',
        item.id,
      );
      count += 1;
    });
  });
  if (!next) return { ok: false, message: '该工单不存在或已完工', count: 0 };
  mirror('repair-advance', { repairId, status: next });
  logger.info('repair', `工单「${title}」流转为 ${next}，通知 ${count} 人`);
  return {
    ok: true,
    message:
      next === 'processing'
        ? `「${title}」已接单维修，已通知报修同学`
        : `「${title}」已标记完工，已通知报修同学验收`,
    count,
  };
}

/**
 * 校园自助设备下单：在线模式先远程确认设备接单成功，再落本地订单；
 * 设备接口异常时直接失败，绝不先扣免费券或写本地成功订单。
 */
export async function placeIotOrder(input: {
  campusId: CampusId;
  deviceId: string;
  amount: number;
  detail?: string;
  pickupCode?: string;
  status?: IotOrder['status'];
  endsAt?: string;
}): Promise<{ ok: boolean; message: string; order?: IotOrder }> {
  if (isGuest()) return { ok: false, message: '游客身份暂不能下单，请先完成认证' };
  const user = currentUser();
  if (getConnectionMode() === 'online') {
    try {
      const res = await fetch('/api/iot/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          campusId: input.campusId,
          deviceId: input.deviceId,
          userId: user.id,
          amount: input.amount,
        }),
      });
      if (!res.ok) {
        logger.warn('iot', `设备接口响应异常 ${res.status}`);
        return { ok: false, message: '设备响应异常，未扣费也未核销打印券' };
      }
    } catch (err) {
      logger.warn('iot', '设备接口连接失败', String(err));
      return { ok: false, message: '设备响应异常，未扣费也未核销打印券' };
    }
  }
  try {
    const order = createIotOrder({ ...input, userId: user.id });
    mirror('iot-order', { orderId: order.orderId, deviceId: order.deviceId });
    logger.info('iot', `设备下单 ${order.orderId}`, { deviceId: order.deviceId });
    return { ok: true, message: '下单成功，设备已启动', order };
  } catch (err) {
    logger.warn('iot', '设备下单失败', String(err));
    return { ok: false, message: '设备暂时不可用，请稍后再试' };
  }
}

/** 全局到点完单扫描：流转为 done 并推送设备对应通知，供 AppProvider 5 秒定时器调用 */
export function settleDueIotOrders(now = Date.now()): IotOrder[] {
  const due = readDb()
    .records.filter((r) => r.kind === 'iot_order')
    .map((r) => r.payload as unknown as IotOrder)
    .filter((o) => o && o.status !== 'done' && o.endsAt && new Date(o.endsAt).getTime() <= now);
  const done: IotOrder[] = [];
  due.forEach((order) => {
    if (!updateIotOrder(order.orderId, 'done')) return;
    done.push(order);
    const meta =
      order.deviceType === 'washer'
        ? { title: '洗衣机已完成', body: `「${order.detail ?? '洗衣'}」已完成，请及时取出衣物。` }
        : order.deviceType === 'coffee'
          ? { title: '咖啡已制作完成', body: '制作完成，请直接到吧台取杯。' }
          : { title: '云打印已完成', body: `「${order.detail ?? '打印'}」已完成，请到打印机取纸。` };
    mutate((db) => {
      pushNotification(db, order.userId, meta.title, meta.body, 'system', order.orderId, '/dorm-life');
    });
    mirror('iot-complete', { orderId: order.orderId });
    logger.info('iot', `订单完成 ${order.orderId}`);
  });
  return done;
}

export function listMyIotOrders(campusId: CampusId, type: IotOrder['deviceType']): IotOrder[] {
  const user = currentUser();
  if (isGuest()) return [];
  return readDb()
    .records.filter((r) => r.kind === 'iot_order' && r.userId === user.id && r.campusId === campusId)
    .map((r) => r.payload as unknown as IotOrder)
    .filter((o) => o?.deviceType === type)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 订单完成：更新状态并推送完成提醒 */
export function completeIotOrder(orderId: string, title: string, body: string): boolean {
  const order = updateIotOrder(orderId, 'done');
  if (!order) return false;
  mutate((db) => {
    pushNotification(db, order.userId, title, body, 'system', orderId);
  });
  mirror('iot-complete', { orderId });
  logger.info('iot', `订单完成 ${orderId}`);
  return true;
}

/** 余位提醒触达：订阅场馆余位回升时写入站内通知 */
export function notifySeatReminder(spotId: string, spotName: string, available: number): void {
  if (isGuest()) return;
  const user = currentUser();
  mutate((db) => {
    pushNotification(
      db,
      user.id,
      `「${spotName}」余位回升`,
      `当前约 ${available} 个空位，可以出发去自习了。`,
      'system',
      spotId,
      '/study-seats',
    );
  });
}

export function staffStats(campusId: CampusId): StaffStats {  const db = readDb();
  const todayPushed = db.dishes.filter((d) => d.campusId === campusId && d.pushedAt && isToday(d.pushedAt)).length;
  const pendingRepairs = db.proposals.filter(
    (p) => p.kind === 'repair' && p.campusId === campusId && p.status !== 'done',
  ).length;
  const devices = listDevices(campusId);
  return {
    todayPushed,
    pendingRepairs,
    onlineDevices: devices.filter((d) => d.status === 'online').length,
    totalDevices: devices.length,
  };
}

/* ------------------------------ 通知 ------------------------------ */

export function listNotifications(userId = currentUser().id): AppNotification[] {
  return readDb()
    .notifications.filter((n) => n.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function unreadCount(userId = currentUser().id): number {
  return readDb().notifications.filter((n) => n.userId === userId && !n.read).length;
}

export function markAllRead(userId = currentUser().id) {
  mutate((db) => {
    db.notifications.forEach((n) => {
      if (n.userId === userId) n.read = true;
    });
  });
}

/** 仅将单条通知标记为已读，保留其他未读 */
export function markNotificationRead(notificationId: string) {
  mutate((db) => {
    const target = db.notifications.find((n) => n.id === notificationId);
    if (target) target.read = true;
  });
}

/* ------------------------------ 广场 ------------------------------ */

/** 树洞匿名展示名：马甲只影响展示，积分与归属仍记在 authorId */
export function displayNameOf(post: CommunityPost): string {
  return post.anonymous && post.anonMask ? post.anonMask : post.authorName;
}

/** 匿名名称违规词：辱骂低俗、涉政违法与冒充官方 / 师长一律拦截 */
const ANON_BANNED_WORDS = [
  '管理员',
  '官方',
  '教务',
  '保卫处',
  '辅导员',
  '校长',
  '书记',
  '班主任',
  '张教授',
  '李老师',
  '王师傅',
  '老师',
  '傻逼',
  '妈的',
  '滚蛋',
  '色情',
  '约炮',
  '赌博',
  '毒品',
  '代考',
  '枪手',
  '法轮',
  '颠覆',
  '暴恐',
];

/** 树洞自定义匿名名称校验：2~12 字，禁止违规词与冒充官方 / 师长 */
export function validateAnonMask(name: string): { ok: boolean; message: string } {
  const value = name.trim();
  if (value.length < 2 || value.length > 12) {
    return { ok: false, message: '匿名名称需为 2~12 个字符，换一个试试' };
  }
  const hit = ANON_BANNED_WORDS.find((w) => value.includes(w));
  if (hit) {
    return { ok: false, message: `「${hit}」属于官方 / 师长或违规词汇，请换一个匿名名称` };
  }
  return { ok: true, message: '' };
}

export function listPosts(opts: { kind?: PostKind; scope?: 'campus' | 'all'; campusId?: CampusId } = {}): CommunityPost[] {
  const db = readDb();
  const pinned = new Set(pinnedPostIds());
  return db.posts
    .filter((p) => (opts.kind ? p.kind === opts.kind : true))
    .filter((p) => {
      if (opts.scope !== 'campus') return true;
      return p.campusId === opts.campusId;
    })
    .sort((a, b) => {
      const pinDiff = Number(pinned.has(b.id)) - Number(pinned.has(a.id));
      if (pinDiff !== 0) return pinDiff;
      return b.createdAt.localeCompare(a.createdAt);
    });
}

export function createPost(input: {
  kind: PostKind;
  scope: 'campus' | 'all';
  campusId: CampusId;
  title: string;
  content: string;
  images: string[];
  tags: string[];
  anonymous?: boolean;
  anonMask?: string;
  partner?: { tag: string; need: number; note?: string };
  lostfound?: { type: '遗失' | '拾获'; contact?: string };
}): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可发布内容' };
  if (input.anonymous) {
    const check = validateAnonMask(input.anonMask || '匿名水之子');
    if (!check.ok) return { ok: false, message: check.message };
  }
  const now = new Date().toISOString();
  try {
    mutate((db) => {
      db.posts.unshift({
        id: uid('post'),
        kind: input.kind,
        scope: input.scope,
        campusId: input.campusId,
        title: input.title,
        content: input.content,
        images: input.images,
        authorId: user.id,
        authorName: user.name,
        tags: input.tags,
        likes: 0,
        likedBy: [],
        comments: [],
        createdAt: now,
        anonymous: input.anonymous,
        anonMask: input.anonymous ? input.anonMask || '匿名水之子' : undefined,
        partner: input.partner
          ? {
              tag: input.partner.tag,
              need: Math.max(2, Math.min(12, Math.round(input.partner.need))),
              members: [user.id],
              note: input.partner.note,
            }
          : undefined,
        lostfound: input.lostfound
          ? {
              type: input.lostfound.type,
              claimed: false,
              reward: 30,
              contact: input.lostfound.contact,
            }
          : undefined,
      });
    });
  } catch (err) {
    if (isQuotaError(err)) return quotaFail();
    throw err;
  }
  mirror('post-create', input);
  logger.info('square', `发布${input.kind}「${input.title}」`);
  return { ok: true, message: input.kind === 'partner' ? '搭子已发布，等同学占坑' : '发布成功，已同步到广场' };
}

/** 搭子报名占坑：满员自动锁定，禁止超员 */
export function joinPartner(postId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可报名搭子' };
  let result: ActionResult = { ok: false, message: '搭子信息不存在' };
  mutate((db) => {
    const post = db.posts.find((p) => p.id === postId && p.kind === 'partner');
    if (!post?.partner) return;
    const info = post.partner;
    if (info.members.includes(user.id)) {
      result = { ok: false, message: '你已在队伍中，按时到集合点就好' };
      return;
    }
    if (info.members.length >= info.need) {
      result = { ok: false, message: '该搭子已满员并锁定，可以关注下次组队' };
      return;
    }
    info.members.push(user.id);
    pushNotification(
      db,
      post.authorId,
      '有同学占了你的搭子位',
      `${user.name} 加入了「${post.title}」，当前 ${info.members.length}/${info.need} 人。`,
      'system',
      post.id,
    );
    const left = info.need - info.members.length;
    result = {
      ok: true,
      message: left > 0 ? `占坑成功，还差 ${left} 人，已通知发起人` : '占坑成功，队伍已满员锁定',
    };
  });
  if (result.ok) {
    mirror('partner-join', { postId });
    logger.info('square', `搭子占坑 ${postId}`);
  }
  return result;
}

/** 失物招领核销：标记已认领，奖励发帖人 +30 浪花（终身一次） */
export function claimLostFound(postId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可协助核销失物招领' };
  let result: ActionResult = { ok: false, message: '失物招领不存在' };
  mutate((db) => {
    const post = db.posts.find((p) => p.id === postId && p.kind === 'lostfound');
    if (!post?.lostfound) return;
    if (post.lostfound.claimed) {
      result = { ok: false, message: '该信息已核销，物品已回到主人手里' };
      return;
    }
    const reward = post.lostfound.reward || 30;
    const isOwner = post.authorId === user.id;
    post.lostfound.claimed = true;
    post.lostfound.claimedBy = isOwner ? `${user.name}（帖主）` : user.name;
    post.lostfound.claimedAt = new Date().toISOString();

    if (isOwner) {
      /* 本人结案仅标记已找回，绝不自我加分防刷 */
      pushNotification(db, user.id, '失物帖已结案', `「${post.title}」已标记为已找回，本人结案不计积分。`, 'system', post.id);
      result = { ok: true, message: '已标记为「已找回」（本人结案不加分）', points: 0 };
      return;
    }

    /* 奖励归属：遗失帖由协助者（认领人）获得，拾获帖由发帖人（拾金不昧者）获得 */
    const beneficiaryId = post.lostfound.type === '遗失' ? user.id : post.authorId;
    const beneficiaryName = beneficiaryId === user.id ? user.name : post.authorName;
    const beneficiaryIsMe = beneficiaryId === user.id;
    const awardedToday = db.pointLogs.some(
      (p) => p.userId === beneficiaryId && p.amount > 0 && isToday(p.createdAt) && p.reason.includes('失物招领核销'),
    );
    if (awardedToday) {
      pushNotification(
        db,
        post.authorId,
        '你的失物招领已核销',
        `「${post.title}」已由 ${user.name} 协助核销；今日失物核销奖励已达 1 次上限，本次不再重复加分。`,
        'system',
        post.id,
        '/square?tab=lostfound',
      );
      result = { ok: true, message: '已标记认领；今日失物核销奖励已达上限，本次不重复加分', points: 0 };
      return;
    }

    award(db, {
      userId: beneficiaryId,
      amount: reward,
      reason: `失物招领核销 · ${post.title}`,
      kind: 'system',
      refId: post.id,
      campusId: post.campusId,
    });
    pushNotification(
      db,
      post.authorId,
      '你的失物招领已核销',
      `「${post.title}」已由 ${user.name} 协助确认，${beneficiaryName} 获得 ${reward} 浪花积分，感谢你让物品回到主人身边。`,
      'system',
      post.id,
      '/square?tab=lostfound',
    );
    pushNotification(
      db,
      user.id,
      beneficiaryIsMe ? '协助核销成功' : '核销成功',
      beneficiaryIsMe
        ? `「${post.title}」已标记认领，感谢协助，奖励 +${reward} 浪花。`
        : `「${post.title}」已标记认领，发帖人获得 +${reward} 浪花。`,
      'system',
      post.id,
      '/square?tab=lostfound',
    );
    result = {
      ok: true,
      message: beneficiaryIsMe ? `已标记认领，感谢协助，奖励 +${reward} 浪花` : `已标记认领，发帖人获得 +${reward} 浪花`,
      points: beneficiaryIsMe ? reward : 0,
    };
  });
  if (result.ok) {
    mirror('lostfound-claim', { postId });
    logger.info('square', `失物招领核销 ${postId}`);
  }
  return result;
}

export function toggleLike(postId: string): { likes: number; liked: boolean; ok: boolean; message: string } {
  if (isGuest()) return { likes: 0, liked: false, ok: false, message: '登录后可点赞，请先到「我的」完成认证' };
  const user = currentUser();
  let likes = 0;
  let liked = false;
  mutate((db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return;
    if (post.likedBy.includes(user.id)) {
      post.likedBy = post.likedBy.filter((x) => x !== user.id);
      post.likes = Math.max(0, post.likes - 1);
      liked = false;
    } else {
      post.likedBy.push(user.id);
      post.likes += 1;
      liked = true;
    }
    likes = post.likes;
  });
  return { likes, liked, ok: true, message: liked ? '已记录你的共鸣' : '已取消点赞' };
}

export function addComment(postId: string, content: string) {
  const user = currentUser();
  if (!content.trim()) return;
  mutate((db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return;
    /* 匿名帖楼主追评仍沿用匿名马甲，绝不暴露真实姓名 */
    const author = isGuest() ? '访客' : post.anonymous && post.authorId === user.id ? `${post.anonMask || '匿名水之子'}（帖主）` : user.name;
    post.comments.push({
      id: uid('cm'),
      author,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    });
  });
}

/* ------------------------------ 社团 ------------------------------ */

export function listClubs(campusId?: CampusId): Club[] {
  const db = readDb();
  const list = campusId ? db.clubs.filter((c) => c.campusId === campusId) : db.clubs;
  // 不做票数排行榜：先按年度荣誉星，其余按名称稳定排序
  return [...list].sort(
    (a, b) => b.honorStars.length - a.honorStars.length || a.name.localeCompare(b.name, 'zh'),
  );
}

/** 报名社团活动：只报名，活动现场打卡后才解锁「活动认可」投票 */
export function signupClub(clubId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可报名社团活动' };
  let result: ActionResult = { ok: false, message: '报名失败' };
  mutate((db) => {
    const club = db.clubs.find((c) => c.id === clubId);
    if (!club) return;
    if (club.activity.signups.includes(user.id)) {
      result = { ok: false, message: '你已报名该活动，到现场完成打卡即可解锁认可' };
      return;
    }
    club.activity.signups.push(user.id);
    pushNotification(
      db,
      user.id,
      `已报名「${club.activity.title}」`,
      `${club.activity.time} · ${club.activity.place}，现场打卡后可参与活动认可`,
      'system',
      clubId,
    );
    result = { ok: true, message: '报名成功，活动现场打卡后即可投票认可' };
  });
  if (result.ok) {
    mirror('club-signup', { clubId });
    logger.info('club', `报名社团活动 ${clubId}`);
  }
  return result;
}

/** 活动现场打卡：报名后打卡计入素拓 +0.4，并解锁活动认可 */
export function checkinClub(clubId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可现场打卡' };
  let result: ActionResult = { ok: false, message: '打卡失败' };
  mutate((db) => {
    const club = db.clubs.find((c) => c.id === clubId);
    if (!club) return;
    if (!club.activity.signups.includes(user.id)) {
      result = { ok: false, message: '请先报名社团活动，再做现场打卡' };
      return;
    }
    const checkedIn = club.activity.checkedIn ?? [];
    if (checkedIn.includes(user.id)) {
      result = { ok: false, message: '你已完成本场活动打卡' };
      return;
    }
    club.activity.checkedIn = [...checkedIn, user.id];
    pushNotification(db, user.id, `已打卡「${club.activity.title}」`, '素拓 +0.4，现可参与活动认可投票', 'system', clubId);
    result = { ok: true, message: '现场打卡成功，素拓 +0.4，已解锁活动认可' };
  });
  if (result.ok) {
    mirror('club-checkin', { clubId });
    logger.info('club', `社团活动打卡 ${clubId}`);
  }
  return result;
}

export function voteClub(clubId: string): { ok: boolean; message: string; votes: number } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可参与活动认可', votes: 0 };
  let votes = 0;
  let ok = false;
  let failMessage = '你已经投过票啦，每个社团每人限投 1 票';
  mutate((db) => {
    const club = db.clubs.find((c) => c.id === clubId);
    if (!club) return;
    if (!(club.activity.checkedIn ?? []).includes(user.id)) {
      failMessage = '需报名并完成活动打卡后方可投票';
      return;
    }
    if (club.votedBy.includes(user.id)) return;
    club.votedBy.push(user.id);
    club.votes += 1;
    votes = club.votes;
    ok = true;
  });
  if (ok) {
    mirror('club-vote', { clubId });
    logger.info('club', `活动认可 ${clubId}`);
  }
  return {
    ok,
    votes,
    message: ok ? '认可成功，感谢你为社团活动点赞' : failMessage,
  };
}

/* ------------------------------ 集市与跑腿 ------------------------------ */

export function listMarketItems(campusId: CampusId, kind: 'secondhand' | 'shop'): MarketItem[] {
  return readDb()
    .marketItems.filter((m) => m.campusId === campusId && m.kind === kind && m.status === 'on')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createMarketItem(input: {
  title: string;
  price: number;
  originalPrice?: number;
  image: string;
  description: string;
  tags: string[];
  campusId: CampusId;
  category?: string;
  condition?: string;
  canShip?: boolean;
}): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可发布闲置' };
  mutate((db) => {
    db.marketItems.unshift({
      id: uid('m'),
      kind: 'secondhand',
      campusId: input.campusId,
      title: input.title,
      price: input.price,
      originalPrice: input.originalPrice,
      image: input.image,
      description: input.description,
      sellerId: user.id,
      sellerName: user.name,
      building: user.homeCampusId === input.campusId ? user.dormBuilding : '校内面交',
      tags: input.tags,
      status: 'on',
      createdAt: new Date().toISOString(),
      category: input.category,
      condition: input.condition,
      canShip: input.canShip,
      messages: [],
    });
  });
  mirror('market-create', input);
  logger.info('market', `二手闲置上架 ${input.title}`);
  return { ok: true, message: '已上架，本校区同学可立即看到' };
}

/** 二手详情：留言议价，可选带一个报价 */
export function addMarketMessage(itemId: string, content: string, offer?: number): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可留言议价' };
  if (!content.trim()) return { ok: false, message: '写点想说的话再发送吧' };
  const db = readDb();
  const item = db.marketItems.find((m) => m.id === itemId);
  if (!item) return { ok: false, message: '商品不存在' };
  mutate((d) => {
    const target = d.marketItems.find((m) => m.id === itemId);
    if (!target) return;
    if (!target.messages) target.messages = [];
    target.messages.push({
      id: uid('mm'),
      author: user.name,
      content: content.trim(),
      offer: offer && offer > 0 ? offer : undefined,
      createdAt: new Date().toISOString(),
    });
    if (item.sellerId !== user.id) {
      pushNotification(
        d,
        item.sellerId,
        '你的闲置收到新留言',
        `${user.name}：${content.trim()}${offer ? `（出价 ¥${offer}）` : ''}`,
        'system',
        itemId,
      );
    }
  });
  mirror('market-message', { itemId, offer });
  return { ok: true, message: '留言已发送，卖家会收到提醒' };
}

/** 二手模拟下单：生成待面交订单、锁定商品并通知卖家 */
export function orderSecondhand(itemId: string, note?: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可下单' };
  const db = readDb();
  const item = db.marketItems.find((m) => m.id === itemId);
  if (!item) return { ok: false, message: '商品不存在' };
  if (item.status !== 'on') return { ok: false, message: '该商品已被拍下或已下架' };
  if (item.sellerId === user.id) return { ok: false, message: '这是你自己发布的闲置' };
  mutate((d) => {
    const target = d.marketItems.find((m) => m.id === itemId);
    if (target) target.status = 'sold';
    d.records.unshift({
      id: uid('rec'),
      kind: 'market_order',
      campusId: item.campusId,
      userId: user.id,
      payload: {
        itemId,
        title: item.title,
        price: item.price,
        sellerId: item.sellerId,
        sellerName: item.sellerName,
        buyerId: user.id,
        buyerName: user.name,
        note: note?.trim() ?? '',
        status: '待面交',
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(
      d,
      item.sellerId,
      '你的闲置已被拍下',
      `${user.name} 拍下了「${item.title}」，¥${item.price}，请约定自提时间${item.canShip ? '或跨校区邮寄' : ''}。`,
      'system',
      itemId,
    );
    pushNotification(
      d,
      user.id,
      '二手订单已生成',
      `「${item.title}」待面交，可在集市订单记录查看。`,
      'system',
      itemId,
    );
  });
  mirror('market-order', { itemId });
  logger.info('market', `二手模拟下单 ${item.title}`);
  return { ok: true, message: `下单成功，请与卖家约定${item.canShip ? '自提或邮寄' : '本楼栋自提'}` };
}

/** 校内商店 SKU 列表（按当前校区） */
export function listShopSkus(campusId: CampusId, storeId?: string): MarketItem[] {
  return readDb()
    .marketItems.filter(
      (m) => m.kind === 'shop' && m.campusId === campusId && m.status === 'on' && (!storeId || m.storeId === storeId),
    )
    .sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
}

export interface MarketOrderRecord {
  recordId: string;
  itemId: string;
  title: string;
  price: number;
  sellerId: string;
  sellerName: string;
  buyerName?: string;
  note?: string;
  status: string;
  createdAt: string;
}

/** 我的二手订单：读取 market_order 记录，买家与卖家都能看到与自己相关的二手待面交订单 */
export function listSecondhandOrders(): MarketOrderRecord[] {
  const user = currentUser();
  if (isGuest()) return [];
  return readDb()
    .records.filter((r) => r.kind === 'market_order' && (r.userId === user.id || (r.payload as { sellerId?: string }).sellerId === user.id))
    .map((r) => ({ recordId: r.id, ...(r.payload as Omit<MarketOrderRecord, 'recordId'>) }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export interface ShopOrderPayload {
  orderId: string;
  storeId: string;
  storeName: string;
  items: { title: string; price: number; qty: number; unit?: string }[];
  total: number;
  mode: 'pickup' | 'dorm';
  address: string;
  status: string;
  pickupCode?: string;
}

/** 校内商店结算：扣库存 + 生成真实订单记录 + 推送自提/配送通知 */
export function createShopOrder(input: {
  campusId: CampusId;
  storeId: string;
  items: { id: string; qty: number }[];
  mode: 'pickup' | 'dorm';
  address: string;
}): ActionResult & { order?: ShopOrderPayload } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可下单' };
  if (!input.items.length) return { ok: false, message: '购物车还是空的' };
  if (input.mode === 'dorm' && !/^\d+号楼$/.test(input.address)) {
    return { ok: false, message: '配送地址请选择纯数字宿舍楼' };
  }
  const db = readDb();
  const picked = input.items.map((row) => {
    const sku = db.marketItems.find((m) => m.id === row.id);
    return { sku, qty: Math.max(1, Math.round(row.qty)) };
  });
  if (picked.some((p) => !p.sku || p.sku.campusId !== input.campusId)) {
    return { ok: false, message: '商品不存在或不属于当前校区' };
  }
  const overStock = picked.find((p) => (p.sku?.stock ?? 0) < p.qty);
  if (overStock?.sku) {
    return { ok: false, message: `「${overStock.sku.title}」库存不足，仅剩 ${overStock.sku.stock ?? 0} 件` };
  }

  const items = picked.map((p) => ({
    title: p.sku!.title,
    price: p.sku!.price,
    qty: p.qty,
    unit: p.sku!.unit,
  }));
  const total = Math.round(items.reduce((s, i) => s + i.price * i.qty, 0) * 10) / 10;
  const storeName = picked[0].sku!.sellerName;
  const pickupCode = `S-${Math.floor(1000 + Math.random() * 9000)}`;
  const order: ShopOrderPayload = {
    orderId: uid('so'),
    storeId: input.storeId,
    storeName,
    items,
    total,
    mode: input.mode,
    address: input.mode === 'pickup' ? `${storeName} 自提点` : input.address,
    status: input.mode === 'pickup' ? '待自提' : '配送中',
    pickupCode,
  };

  mutate((d) => {
    picked.forEach((p) => {
      const target = d.marketItems.find((m) => m.id === p.sku!.id);
      if (target && typeof target.stock === 'number') {
        target.stock = Math.max(0, target.stock - p.qty);
      }
    });
    d.records.unshift({
      id: uid('rec'),
      kind: 'shop_order',
      campusId: input.campusId,
      userId: user.id,
      payload: { ...order, createdAt: new Date().toISOString() },
      createdAt: new Date().toISOString(),
    });
    pushNotification(
      d,
      user.id,
      input.mode === 'pickup' ? '校内商店订单已生成' : '校内商店订单已接单',
      input.mode === 'pickup'
        ? `${storeName} · ¥${total}，下课后凭 ${pickupCode} 到店自提。`
        : `${storeName} · ¥${total}，30 分钟内配送至 ${input.address}。`,
      'system',
      order.orderId,
    );
  });
  mirror('shop-order', { ...order, campusId: input.campusId });
  logger.info('shop', `校内商店下单 ${storeName} ¥${total}`);
  return {
    ok: true,
    message:
      input.mode === 'pickup'
        ? `下单成功 ¥${total}，凭 ${pickupCode} 下课后到${storeName}自提`
        : `下单成功 ¥${total}，30 分钟内送达 ${input.address}`,
    order,
  };
}

/** 我的校内商店订单（仅新版购物车订单） */
export function listShopOrders(): (ShopOrderPayload & { recordId: string; createdAt: string; campusId?: CampusId })[] {
  const user = currentUser();
  if (isGuest()) return [];
  return readDb()
    .records.filter((r) => r.kind === 'shop_order' && r.userId === user.id && r.payload.storeId)
    .map((r) => ({
      ...(r.payload as unknown as ShopOrderPayload),
      recordId: r.id,
      createdAt: r.createdAt,
      campusId: r.campusId,
    }));
}

export function listErrands(campusId: CampusId): ErrandOrder[] {
  return readDb()
    .errands.filter((e) => e.campusId === campusId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createErrand(input: {
  campusId: CampusId;
  title: string;
  detail: string;
  from: string;
  to: string;
  reward: number;
  deadlineText: string;
}): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可发布跑腿' };
  mutate((db) => {
    db.errands.unshift({
      id: uid('e'),
      campusId: input.campusId,
      title: input.title,
      detail: input.detail,
      from: input.from,
      to: input.to,
      reward: input.reward,
      deadlineText: input.deadlineText,
      publisherName: user.name,
      publisherId: user.id,
      status: 'open',
      createdAt: new Date().toISOString(),
    });
  });
  mirror('errand-create', input);
  return { ok: true, message: '跑腿需求已发布，本校区同学可接单' };
}

export function takeErrand(errandId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可接单' };
  let result: ActionResult = { ok: false, message: '接单失败' };
  mutate((db) => {
    const order = db.errands.find((e) => e.id === errandId);
    if (!order) return;
    if (order.publisherId === user.id) {
      result = { ok: false, message: '这是你自己发布的跑腿，不能自己接单' };
      return;
    }
    if (order.status !== 'open') {
      result = { ok: false, message: '该订单已被接走' };
      return;
    }
    order.status = 'taken';
    order.takerName = user.name;
    order.takerId = user.id;
    pushNotification(
      db,
      order.publisherId,
      '你的跑腿订单已被接单',
      `${user.name} 接下了「${order.title}」，请留意联系方式。`,
      'system',
      order.id,
    );
    result = { ok: true, message: '抢单成功，取到物品后记得点「开始配送」' };
  });
  mirror('errand-take', { errandId });
  return result;
}

/** 接单人开始配送：进行中 → 配送中 */
export function startErrandDelivery(errandId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可操作订单' };
  let result: ActionResult = { ok: false, message: '订单状态不可操作' };
  mutate((db) => {
    const order = db.errands.find((e) => e.id === errandId);
    if (!order) return;
    if (order.takerId !== user.id) {
      result = { ok: false, message: '只有接单人可以开始配送' };
      return;
    }
    if (order.status !== 'taken') return;
    order.status = 'delivering';
    pushNotification(
      db,
      order.publisherId,
      '你的跑腿正在配送中',
      `${user.name} 已取到物品，正在送往「${order.to}」。`,
      'system',
      order.id,
    );
    result = { ok: true, message: '已开始配送，送达后可确认完成' };
  });
  mirror('errand-delivering', { errandId });
  return result;
}

/** 完成确认：赏金自动计入接单人跑腿钱包，并双向推送通知 */
export function completeErrand(errandId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可确认订单' };
  let result: ActionResult = { ok: false, message: '操作失败' };
  mutate((db) => {
    const order = db.errands.find((e) => e.id === errandId);
    if (!order) return;
    if (order.status === 'done') {
      result = { ok: false, message: '该订单已完成结算' };
      return;
    }
    if (order.status === 'open') {
      result = { ok: false, message: '还没有人接单，无法完成' };
      return;
    }
    if (order.status !== 'delivering') {
      result = { ok: false, message: '接单人还未开始配送，暂不能确认完单' };
      return;
    }
    if (user.id !== order.publisherId) {
      result = { ok: false, message: '仅发布人可在配送中确认完单，接单人不能自行结算赏金' };
      return;
    }
    const amount = Math.round(order.reward * 10) / 10;
    order.status = 'done';
    if (order.takerId) {
      order.settled = true;
      db.records.unshift({
        id: uid('rec'),
        kind: 'errand_wallet',
        campusId: order.campusId,
        userId: order.takerId,
        payload: {
          orderId: order.id,
          title: `跑腿订单完成：${order.title}`,
          amount,
          at: new Date().toISOString(),
        },
        createdAt: new Date().toISOString(),
      });
      award(db, {
        userId: order.takerId,
        amount: 5,
        reason: `跑腿订单入账：${order.title}`,
        kind: 'order',
        refId: order.id,
        campusId: order.campusId,
      });
      pushNotification(
        db,
        order.takerId,
        '跑腿赏金已入账',
        `「${order.title}」赏金 ¥${amount} 已计入跑腿钱包，浪花 +5。`,
        'system',
        order.id,
      );
      pushNotification(
        db,
        order.publisherId,
        '跑腿订单已送达',
        `「${order.title}」已完成，赏金 ¥${amount} 已结算给 ${order.takerName ?? '接单人'}。`,
        'system',
        order.id,
      );
      result = {
        ok: true,
        message: `订单已完成，赏金 ¥${amount} 已入账${order.takerName ?? '接单人'}的跑腿钱包`,
        points: 5,
      };
    } else {
      result = { ok: true, message: '订单已完成' };
    }
  });
  if (result.ok) mirror('errand-complete', { errandId });
  return result;
}

/** 接单人跑腿钱包：累计赏金与流水 */
export function getErrandWallet(userId = currentUser().id): {
  balance: number;
  entries: { id: string; title: string; amount: number; createdAt: string }[];
} {
  const entries = readDb()
    .records.filter((r) => r.kind === 'errand_wallet' && r.userId === userId)
    .map((r) => ({
      id: r.id,
      title: String(r.payload.title ?? '跑腿订单'),
      amount: Number(r.payload.amount ?? 0),
      createdAt: r.createdAt,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    balance: Math.round(entries.reduce((s, e) => s + e.amount, 0) * 10) / 10,
    entries,
  };
}

/* ------------------------------ 校园共创 / 报修 ------------------------------ */

export function listProposals(campusId: CampusId, kind?: 'repair' | 'proposal'): ProposalAndRepair[] {
  return readDb()
    .proposals.filter((p) => p.campusId === campusId && (kind ? p.kind === kind : true))
    .sort((a, b) => b.supports - a.supports);
}

/** 校园共创默认支持「看三校」 */
export function listAllProposals(kind?: 'repair' | 'proposal'): ProposalAndRepair[] {
  return readDb()
    .proposals.filter((p) => (kind ? p.kind === kind : true))
    .sort((a, b) => b.supports - a.supports);
}

export function listSecondhand(campusId: CampusId, scope: 'campus' | 'all' = 'campus'): MarketItem[] {
  return readDb()
    .marketItems.filter((m) => m.kind === 'secondhand' && m.status === 'on' && (scope === 'all' || m.campusId === campusId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function createProposal(input: {
  kind: 'repair' | 'proposal';
  campusId: CampusId;
  title: string;
  content: string;
  location: string;
  images: string[];
}): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可提交' };
  mutate((db) => {
    db.proposals.unshift({
      id: uid('pr'),
      kind: input.kind,
      campusId: input.campusId,
      title: input.title,
      content: input.content,
      location: input.location,
      images: input.images,
      status: 'submitted',
      supports: 1,
      supporters: [user.id],
      deptReply: '已进入受理队列，相关部门将在 1-3 个工作日内答复。',
      timeline: [
        { key: 'submit', label: input.kind === 'repair' ? '报修提交' : '提交建议', time: '刚刚', done: true },
        { key: 'review', label: '部门受理', done: false },
        { key: 'process', label: input.kind === 'repair' ? '维修处理中' : '落地处理中', done: false },
        { key: 'done', label: '完成确认', done: false },
      ],
      authorName: user.name,
      createdAt: new Date().toISOString(),
    });
  });
  mirror('proposal-create', input);
  return { ok: true, message: input.kind === 'repair' ? '报修已提交，维修师傅将尽快接单' : '建议已提交，等待部门受理' };
}

export function supportProposal(id: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可联名附议' };
  let result: ActionResult = { ok: false, message: '附议失败' };
  const saved = runMutation((db) => {
    const item = db.proposals.find((p) => p.id === id);
    if (!item) return;
    if (item.supporters.includes(user.id)) {
      result = { ok: false, message: '你已经附议过这条提案啦' };
      return;
    }
    item.supporters.push(user.id);
    item.supports += 1;
    const ach = unlock(db, user.id, 'proposal_partner');
    const earned = award(db, {
      userId: user.id,
      amount: 5,
      reason: `联名附议「${item.title}」`,
      kind: 'proposal',
      refId: item.id,
      campusId: item.campusId,
      enforceCap: true,
    });
    result = {
      ok: true,
      message: `附议成功，当前 ${item.supports} 人联名，${earned.message}`,
      points: earned.awarded,
    };
    if (ach) {
      result.achievement = ach;
      pushNotification(db, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
  });
  if (!saved) return quotaFail();
  mirror('proposal-support', { id });
  return result;
}

/* ------------------------------ 学业 ------------------------------ */

export function listCourses(): Course[] {
  return [...readDb().courses].sort((a, b) => b.heat - a.heat);
}

export function claimCourse(courseId: string, guide?: string): ActionResult {
  const user = currentUser();
  if (user.role !== 'teacher') return { ok: false, message: '请切换到教师端（张教授）认领课程' };
  let result: ActionResult = { ok: false, message: '认领失败' };
  mutate((db) => {
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) return;
    if (course.claimed && course.teacher !== user.name) {
      result = { ok: false, message: `「${course.name}」已由 ${course.teacher} 认领，不能覆盖他人课程` };
      return;
    }
    course.claimed = true;
    course.teacher = user.name;
    if (guide) course.aiGuide = guide;
    result = { ok: true, message: `已认领「${course.name}」，学生将看到「✓ 教师已认领」` };
  });
  mirror('course-claim', { courseId });
  return result;
}

export function addPrivateAdvice(courseId: string, content: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可提交匿名建议' };
  if (!content.trim()) return { ok: false, message: '建议内容不能为空' };
  mutate((db) => {
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) return;
    course.feedbacksJson.unshift({
      id: uid('pa'),
      content: content.trim(),
      authorName: '匿名同学',
      createdAt: new Date().toISOString(),
      adopted: false,
    });
  });
  mirror('course-advice', { courseId, content });
  return { ok: true, message: '已匿名送达授课教师，仅老师可见' };
}

export function adoptAdvice(courseId: string, adviceId: string): ActionResult {
  const user = currentUser();
  if (user.role !== 'teacher') return { ok: false, message: '仅教师可采纳建议' };
  let result: ActionResult = { ok: false, message: '操作失败' };
  mutate((db) => {
    const course = db.courses.find((c) => c.id === courseId);
    const advice = course?.feedbacksJson.find((a) => a.id === adviceId);
    if (!course || !advice) return;
    if (course.teacher !== user.name) {
      result = { ok: false, message: '仅本人认领课程的私密建议可采纳' };
      return;
    }
    advice.adopted = true;
    result = { ok: true, message: '已标记「已阅采纳」，学生端会看到你的回应' };
  });
  return result;
}

/** 教师工作台汇总：仅统计本人认领课程的私密建议与待阅数 */
export function teacherStats(userName = currentUser().name) {
  const courses = readDb().courses;
  const mine = courses.filter((c) => c.claimed && c.teacher === userName);
  const totalAdvice = mine.reduce((s, c) => s + c.feedbacksJson.length, 0);
  const pendingAdvice = mine.reduce((s, c) => s + c.feedbacksJson.filter((a) => !a.adopted).length, 0);
  return {
    totalAdvice,
    pendingAdvice,
    claimed: mine.length,
    unclaimed: courses.filter((c) => !c.claimed),
    courses: mine,
  };
}

/** 学生提交 AI 润色通关攻略：每门课限一次，提交 +15 浪花 */
export function addCourseGuide(courseId: string, content: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可提交通关攻略' };
  const user = currentUser();
  if (user.role !== 'student') return { ok: false, message: '请切换到学生端提交攻略' };
  if (!content.trim()) return { ok: false, message: '攻略内容不能为空' };
  let result: ActionResult = { ok: false, message: '提交失败' };
  const saved = runMutation((db) => {
    const course = db.courses.find((c) => c.id === courseId);
    if (!course) return;
    if (course.guides.some((g) => g.authorId === user.id)) {
      result = { ok: false, message: '这门课你已经提交过攻略了，可继续查看同学的分享' };
      return;
    }
    course.guides.unshift({
      id: uid('cg'),
      content: content.trim(),
      authorId: user.id,
      authorName: user.name,
      createdAt: new Date().toISOString(),
    });
    course.heat += 1;
    const res = award(db, {
      userId: user.id,
      amount: 15,
      reason: `提交「${course.name}」通关攻略`,
      kind: 'activity',
      refId: course.id,
      campusId: user.homeCampusId,
      enforceCap: true,
    });
    result = { ok: true, message: `攻略已发布，${res.message}`, points: res.awarded };
  });
  if (!saved) return quotaFail();
  if (result.ok) {
    mirror('course-guide', { courseId });
    logger.info('academic', `提交通关攻略 ${courseId}`);
  }
  return result;
}

export function getRecordPayloads<T>(kind: RecordKind): (T & { recordId: string })[] {
  return readDb()
    .records.filter((r) => r.kind === kind)
    .map((r) => ({ ...(r.payload as object), recordId: r.id }) as T & { recordId: string });
}

export function addRecord(kind: RecordKind, payload: Record<string, unknown>, campusId?: CampusId): CampusRecord {
  const user = currentUser();
  const draft: CampusRecord = {
    id: uid('rec'),
    kind,
    campusId,
    userId: user.id,
    payload,
    createdAt: new Date().toISOString(),
  };
  if (isGuest()) {
    logger.warn('auth', '游客身份拦截写入：登录后可发布拼车 / 上传资料');
    return draft;
  }
  mutate((db) => {
    db.records.unshift(draft);
  });
  return draft;
}

/* ------------------------------ 拼车大厅（自由表单发布） ------------------------------ */

export interface CarpoolPayload {
  from?: string;
  to?: string;
  date?: string;
  time?: string;
  seats: number;
  note?: string;
  publisherId?: string;
  publisherName?: string;
  occupants?: string[];
  /** 旧版种子兼容字段 */
  route?: string;
  price?: number;
  contact?: string;
}

export interface CarpoolRecord extends CarpoolPayload {
  recordId: string;
  campusId: CampusId;
  createdAt: string;
}

/** 拼车出发时间：优先 date + time，兼容旧版「今天 / 明天 HH:mm」 */
export function carpoolDepartureMs(item: CarpoolPayload): number | null {
  if (item.date && item.time) {
    const ms = new Date(`${item.date}T${item.time}`).getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  const matched = /(今天|明天)\s*(\d{1,2}):(\d{2})/.exec(item.time ?? '');
  if (!matched) return null;
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  if (matched[1] === '明天') base.setDate(base.getDate() + 1);
  base.setHours(Number(matched[2]), Number(matched[3]), 0, 0);
  return base.getTime();
}

/** 拼车单：默认返回三校区全部记录（新发布天然置顶），可选按发起校区轻量筛选 */
export function listCarpools(campusId?: CampusId): CarpoolRecord[] {
  const db = readDb();
  return db.records
    .filter((r) => r.kind === 'carpool' && (!campusId || r.campusId === campusId))
    .map((r) => {
      const payload = r.payload as unknown as CarpoolPayload;
      const publisher = db.users.find((u) => u.id === (payload.publisherId ?? r.userId));
      return {
        ...payload,
        recordId: r.id,
        campusId: r.campusId as CampusId,
        publisherId: payload.publisherId ?? r.userId ?? '',
        publisherName: payload.publisherName ?? publisher?.name ?? '同学',
        createdAt: r.createdAt,
      };
    });
}

/** 自由表单发布拼车：写入 CampusRecord(kind='carpool')，立即置顶并同步镜像 */
export function publishCarpool(input: {
  campusId: CampusId;
  from: string;
  to: string;
  date: string;
  time: string;
  seats: number;
  note?: string;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可发布拼车，请先完成认证' };
  const user = currentUser();
  const from = input.from.trim();
  const to = input.to.trim();
  if (!from) return { ok: false, message: '请填写出发地' };
  if (!to) return { ok: false, message: '请填写目的地' };
  if (!input.date || !input.time) return { ok: false, message: '请选择出发日期与时间' };
  const departure = new Date(`${input.date}T${input.time}`).getTime();
  if (Number.isNaN(departure)) return { ok: false, message: '出发时间格式不正确' };
  if (departure <= Date.now()) return { ok: false, message: '出发时间需晚于当前时间' };
  const seats = Math.max(1, Math.min(4, Math.round(input.seats) || 1));
  const note = input.note?.trim() ?? '';
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'carpool',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        from,
        to,
        date: input.date,
        time: input.time,
        seats,
        note,
        publisherId: user.id,
        publisherName: user.name,
        occupants: [],
      },
      createdAt: new Date().toISOString(),
    });
  });
  mirror('carpool-create', { campusId: input.campusId, from, to, date: input.date, time: input.time, seats });
  logger.info('carpool', `发布拼车 ${from} → ${to} ${input.date} ${input.time}`);
  return { ok: true, message: `拼车已发布到${CAMPUS_NAME[input.campusId]}，仅本校区同学可见` };
}

/** 取消发布：仅发布人本人可撤回自己的拼车单 */
export function cancelCarpool(recordId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可取消自己发布的拼车' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '拼车信息不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'carpool');
    if (!rec) return;
    if (rec.userId !== user.id) {
      result = { ok: false, message: '只能取消自己发布的拼车' };
      return;
    }
    db.records = db.records.filter((r) => r.id !== recordId);
    result = { ok: true, message: '拼车已取消发布' };
  });
  if (result.ok) {
    mirror('carpool-cancel', { recordId });
    logger.info('carpool', `取消拼车 ${recordId}`);
  }
  return result;
}

/** 拼车大厅占坑：扣减余座、记录乘客并同时通知发起人与占坑人 */
export function joinCarpool(recordId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可占坑拼车' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '拼车信息不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'carpool');
    if (!rec) return;
    const payload = rec.payload as unknown as CarpoolPayload;
    const seats = Number(payload.seats ?? 0);
    const occupants = Array.isArray(payload.occupants) ? payload.occupants : [];
    const routeLabel = payload.from && payload.to ? `${payload.from} → ${payload.to}` : payload.route ?? '拼车';
    if (rec.userId === user.id) {
      result = { ok: false, message: '这是你发布的拼车，无需重复占坑' };
      return;
    }
    if (occupants.includes(user.id)) {
      result = { ok: false, message: '你已经占坑这条拼车了' };
      return;
    }
    const departure = carpoolDepartureMs(payload);
    if (departure !== null && departure <= Date.now()) {
      result = { ok: false, message: '该拼车已发车，不能再占坑' };
      return;
    }
    if (seats <= 0) {
      result = { ok: false, message: '该拼车已满员，换一条同行信息试试' };
      return;
    }
    rec.payload = { ...payload, seats: seats - 1, occupants: [...occupants, user.id] };
    pushNotification(
      db,
      user.id,
      '拼车占坑成功',
      `${routeLabel} · 还差 ${seats - 1} 人，请尽快联系发起人确认。`,
      'system',
      recordId,
      '/transport',
    );
    if (rec.userId && rec.userId !== user.id) {
      const remain = Math.max(0, seats - 1);
      pushNotification(
        db,
        rec.userId,
        remain === 0 ? '你的拼车已满员' : '有人加入了你的拼车',
        remain === 0
          ? `${user.name} 占下了最后一个位置，「${routeLabel}」已满员。`
          : `${user.name} 占坑了「${routeLabel}」，当前还差 ${remain} 人。`,
        'system',
        recordId,
        '/transport',
      );
    }
    result = { ok: true, message: `占坑成功，还差 ${seats - 1} 人，请联系发起人确认` };
  });
  if (result.ok) {
    mirror('carpool-join', { recordId });
    logger.info('carpool', `拼车占坑 ${recordId}`);
  }
  return result;
}

/** 自习打卡：写入校区记录，用于周度自习时长统计 */
export function checkInStudy(input: { campusId: CampusId; spotId: string; spotName: string }): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可自习打卡' };
  const user = currentUser();
  const now = new Date().toISOString();
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'study_checkin',
      campusId: input.campusId,
      userId: user.id,
      payload: { spotId: input.spotId, spotName: input.spotName, type: 'checkin', at: now },
      createdAt: now,
    });
  });
  mirror('study-checkin', { spotId: input.spotId });
  logger.info('study', `自习打卡 ${input.spotName}`);
  return { ok: true, message: `已在「${input.spotName}」完成自习打卡` };
}

/** 校准余座：携带真实余座数，每个自习点每天一次，奖励 +5 浪花 */
export function calibrateStudySeats(input: {
  campusId: CampusId;
  spotId: string;
  spotName: string;
  available: number;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可校准余座' };
  const available = Math.round(input.available);
  if (!Number.isFinite(available) || available < 0) return { ok: false, message: '请输入有效余座数' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '今日已校准过这个自习点' };
  const saved = runMutation((db) => {
    const refId = `calib_${input.spotId}`;
    const already = db.pointLogs.some(
      (p) => p.userId === user.id && p.refId === refId && isToday(p.createdAt),
    );
    if (already) return;
    const res = award(db, {
      userId: user.id,
      amount: 5,
      reason: `校准余座 · ${input.spotName}`,
      kind: 'report',
      refId,
      campusId: input.campusId,
      enforceCap: true,
    });
    db.records.unshift({
      id: uid('rec'),
      kind: 'study_checkin',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        spotId: input.spotId,
        spotName: input.spotName,
        type: 'calibrate',
        available,
        at: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '余座校准成功', `「${input.spotName}」余座数据已更新，${res.message}。`, 'system', refId);
    result = { ok: true, message: `校准成功，余座已更新，${res.message}` };
  });
  if (!saved) return quotaFail();
  if (result.ok) {
    mirror('study-calibrate', { spotId: input.spotId });
    logger.info('study', `校准余座 ${input.spotName}`);
  }
  return result;
}

/** 自习页回显：今日打卡 / 校准点与已提交的空教室借用，重进页面不丢状态 */
export function getStudyTodayState(campusId: CampusId): {
  checked: string[];
  calibrated: string[];
  borrowedRooms: string[];
} {
  if (isGuest()) return { checked: [], calibrated: [], borrowedRooms: [] };
  const userId = currentUser().id;
  const checked: string[] = [];
  const calibrated: string[] = [];
  const borrowedRooms: string[] = [];
  readDb().records.forEach((r) => {
    if (r.userId !== userId) return;
    const payload = r.payload as { spotId?: string; type?: string; title?: string; status?: string };
    if (r.kind === 'study_checkin' && r.campusId === campusId && isToday(r.createdAt)) {
      if (payload.type === 'checkin' && payload.spotId) checked.push(payload.spotId);
      if (payload.type === 'calibrate' && payload.spotId) calibrated.push(payload.spotId);
    }
    if (r.kind === 'aolan_req' && r.campusId === campusId && payload.type === '空教室借用') {
      if (payload.status !== '已驳回' && payload.title) borrowedRooms.push(payload.title.replace(' 借用申请', ''));
    }
  });
  return { checked, calibrated, borrowedRooms };
}

/** 今日各馆最新校准余座：自律页与首页读取时覆盖 AI 估算值 */
export function getTodaySeatCalibrations(campusId: CampusId): Record<string, number> {  const latest: Record<string, { at: string; available: number }> = {};
  readDb().records.forEach((r) => {
    if (r.kind !== 'study_checkin' || r.campusId !== campusId || !isToday(r.createdAt)) return;
    const payload = r.payload as { spotId?: string; type?: string; available?: number };
    if (payload.type !== 'calibrate' || !payload.spotId || typeof payload.available !== 'number') return;
    const prev = latest[payload.spotId];
    if (!prev || prev.at < r.createdAt) latest[payload.spotId] = { at: r.createdAt, available: payload.available };
  });
  return Object.keys(latest).reduce<Record<string, number>>((map, key) => {
    map[key] = Math.max(0, Math.round(latest[key].available));
    return map;
  }, {});
}

/** 统一余座视图：AI 估算 + 今日真实校准合并，首页 / 自习页 / AI 快照共用 */
export function getCalibratedLibrarySeats(campusId: CampusId) {
  const calibrations = getTodaySeatCalibrations(campusId);
  return getLibrarySeats(campusId).map((seat) =>
    typeof calibrations[seat.id] === 'number'
      ? { ...seat, available: Math.min(seat.total, calibrations[seat.id]) }
      : seat,
  );
}

/** 番茄专注完成：记录一次自习并发放 +5 浪花（每日上限 2 次） */
export function completeFocusSession(input: {
  campusId: CampusId;
  spotId: string;
  spotName: string;
  minutes: number;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可记录专注时长' };
  const user = currentUser();
  let result: ActionResult = { ok: true, message: '专注完成，今日奖励已达 2 次上限，仍可继续计时' };
  const saved = runMutation((db) => {
    const now = new Date().toISOString();
    db.records.unshift({
      id: uid('rec'),
      kind: 'study_checkin',
      campusId: input.campusId,
      userId: user.id,
      payload: { spotId: input.spotId, spotName: input.spotName, type: 'focus', minutes: input.minutes, at: now },
      createdAt: now,
    });
    const rewarded = db.pointLogs.filter(
      (p) => p.userId === user.id && p.reason.startsWith('番茄专注') && isToday(p.createdAt),
    ).length;
    if (rewarded >= 2) return;
    const res = award(db, {
      userId: user.id,
      amount: 5,
      reason: `番茄专注 · ${input.spotName}`,
      kind: 'system',
      refId: `focus_${Date.now()}`,
      campusId: input.campusId,
      enforceCap: true,
    });
    result = { ok: true, message: `专注 ${input.minutes} 分钟完成，${res.message}` };
  });
  if (!saved) return quotaFail();
  mirror('study-focus', { spotId: input.spotId });
  logger.info('study', `番茄专注完成 ${input.spotName}`);
  return result;
}

export function listTimetable(): (TimetableSlot & { recordId: string })[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb()
    .records.filter((r) => r.kind === 'timetable' && r.userId === userId)
    .map((r) => ({ ...(r.payload as object), recordId: r.id }) as TimetableSlot & { recordId: string })
    .sort((a, b) => (a.weekday === b.weekday ? a.startSlot - b.startSlot : a.weekday - b.weekday));
}

export function listGrades(): GradeItem[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb()
    .records.filter((r) => r.kind === 'grade' && r.userId === userId)
    .map((r) => r.payload as unknown as GradeItem);
}

export function gradePoint(score: number): number {
  if (score >= 90) return 4.0;
  if (score >= 85) return 3.7;
  if (score >= 82) return 3.3;
  if (score >= 78) return 3.0;
  if (score >= 75) return 2.7;
  if (score >= 72) return 2.3;
  if (score >= 68) return 2.0;
  if (score >= 64) return 1.5;
  if (score >= 60) return 1.0;
  return 0;
}

export function gpaOf(grades: GradeItem[]): { gpa: number; credits: number; weighted: number } {
  const credits = grades.reduce((s, g) => s + g.credit, 0);
  // 百分制学分加权平均
  const weighted = credits ? grades.reduce((s, g) => s + g.score * g.credit, 0) / credits : 0;
  // 4.0 制学分加权绩点
  const gpa = credits ? grades.reduce((s, g) => s + gradePoint(g.score) * g.credit, 0) / credits : 0;
  return {
    gpa: Math.round(gpa * 100) / 100,
    credits,
    weighted: Math.round(weighted * 100) / 100,
  };
}

const WEEKDAY_MAP: Record<string, number> = {
  周一: 1,
  周二: 2,
  周三: 3,
  周四: 4,
  周五: 5,
  周六: 6,
  周日: 7,
};

export function listCareer(): (CareerItem & { recordId: string })[] {
  return getRecordPayloads<CareerItem>('career');
}

/** 校友内推面经（随种子数据发布） */
export function listAlumniReferrals() {
  return readDb().alumniReferrals;
}

/** 个人投递看板 */
export interface JobApplication {
  id: string;
  careerId?: string;
  company: string;
  title: string;
  industry: string;
  stage: number;
  appliedAt: string;
}

export const JOB_STAGES = ['已投递', '笔试', '面试', 'Offer'];

export function listApplications(userId = currentUser().id): (JobApplication & { recordId: string })[] {
  return getRecordPayloads<JobApplication>('job_app')
    .filter((a) => {
      const rec = readDb().records.find((r) => r.id === a.recordId);
      return !rec?.userId || rec.userId === userId;
    })
    .sort((a, b) => b.appliedAt.localeCompare(a.appliedAt));
}

export function applyJob(career: CareerItem): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可投递岗位' };
  const user = currentUser();
  const exists = listApplications(user.id).some((a) => a.careerId === career.id);
  if (exists) return { ok: false, message: '该岗位已在你的投递看板中' };
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'job_app',
      campusId: career.campusId,
      userId: user.id,
      payload: {
        id: uid('app'),
        careerId: career.id,
        company: career.company,
        title: career.title,
        industry: career.industry,
        stage: 0,
        appliedAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '投递已记录', `${career.company} · ${career.title}，进度可在投递看板查看。`, 'academic', career.id, '/academics?tab=career');
  });
  mirror('job-apply', { careerId: career.id });
  return { ok: true, message: `已加入投递看板 · ${career.company}` };
}

export function advanceApplication(recordId: string): ActionResult {
  let result: ActionResult = { ok: false, message: '投递记录不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'job_app');
    if (!rec) return;
    const payload = rec.payload as unknown as JobApplication;
    if (payload.stage >= JOB_STAGES.length - 1) {
      result = { ok: false, message: '已到最终 Offer 阶段，静候佳音' };
      return;
    }
    payload.stage += 1;
    rec.payload = payload as unknown as Record<string, unknown>;
    result = { ok: true, message: `${payload.company} 进度更新为「${JOB_STAGES[payload.stage]}」` };
  });
  return result;
}

/** 考研打卡：每日一次，奖励 +5 浪花 */
export function hasKaoyanCheckinToday(userId = currentUser().id): boolean {
  return readDb().records.some(
    (r) => r.kind === 'kaoyan_checkin' && r.userId === userId && isToday(r.createdAt),
  );
}

export function kaoyanCheckIn(): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可参与考研打卡' };
  const user = currentUser();
  if (hasKaoyanCheckinToday(user.id)) return { ok: false, message: '今天已经打过卡了，明天继续保持' };
  let points = 0;
  let message = '考研打卡成功，稳住节奏';
  const saved = runMutation((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'kaoyan_checkin',
      campusId: user.homeCampusId,
      userId: user.id,
      payload: { at: new Date().toISOString(), minutes: 60 },
      createdAt: new Date().toISOString(),
    });
    const res = award(db, {
      userId: user.id,
      amount: 5,
      reason: '考研打卡',
      kind: 'activity',
      campusId: user.homeCampusId,
      enforceCap: true,
    });
    points = res.awarded;
    message = `考研打卡成功，${res.message}，稳住节奏`;
  });
  if (!saved) return quotaFail();
  return { ok: true, message, points };
}

/** 公开蹭课组队：按课表节次聚合 */
export interface AuditGroup {
  slotId: string;
  name: string;
  location: string;
  note: string;
  members: string[];
  recordId: string;
}

export function listAuditGroups(): AuditGroup[] {
  return getRecordPayloads<Omit<AuditGroup, 'recordId'>>('audit_group').map((g) => ({
    ...g,
    recordId: (g as unknown as { recordId: string }).recordId,
  }));
}

export function joinAuditGroup(slot: TimetableSlot): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可加入蹭课组队' };
  const user = currentUser();
  const groups = listAuditGroups();
  const mine = groups.find((g) => g.slotId === slot.id);
  if (mine?.members.includes(user.id)) return { ok: false, message: '你已经在这节课的组队里了' };
  let result: ActionResult = { ok: false, message: '组队失败' };
  mutate((db) => {
    const rec = db.records.find((r) => r.kind === 'audit_group' && (r.payload as { slotId?: string }).slotId === slot.id);
    if (rec) {
      const payload = rec.payload as unknown as AuditGroup;
      payload.members.push(user.id);
      rec.payload = payload as unknown as Record<string, unknown>;
    } else {
      db.records.unshift({
        id: uid('rec'),
        kind: 'audit_group',
        campusId: user.homeCampusId,
        userId: user.id,
        payload: {
          slotId: slot.id,
          name: slot.name,
          location: slot.location,
          note: '公开蹭课组队 · 结伴旁听不孤单',
          members: [user.id],
        },
        createdAt: new Date().toISOString(),
      });
    }
    const count = rec ? (rec.payload as unknown as AuditGroup).members.length : 1;
    result = { ok: true, message: `已加入「${slot.name}」蹭课组队，当前 ${count} 人` };
  });
  return result;
}

export function isCareerJoined(careerId: string): boolean {
  return listTimetable().some((t) => (t as TimetableSlot & { careerId?: string }).careerId === careerId);
}

/** 小时 → 课表节次（仅用于宣讲会精准落座） */
function slotOfHour(hour: number): number {
  if (hour <= 8) return 1;
  if (hour === 9) return 2;
  if (hour === 10) return 3;
  if (hour === 11) return 4;
  if (hour === 12) return 4;
  if (hour === 13) return 5;
  if (hour === 14) return 5;
  if (hour === 15) return 6;
  if (hour === 16) return 6;
  if (hour === 17) return 7;
  if (hour === 18) return 8;
  if (hour === 19) return 9;
  if (hour === 20) return 9;
  if (hour === 21) return 10;
  if (hour === 22) return 11;
  return Math.min(12, SLOT_TIMES.length);
}

export function joinCareerTalk(career: CareerItem): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可加入课表' };
  if (career.type !== 'talk') return { ok: false, message: '校招岗位不支持加入课表，请前往宣讲会卡片操作' };
  if (isCareerJoined(career.id)) return { ok: false, message: '该宣讲会已在你的课表中' };
  const weekday = Object.keys(WEEKDAY_MAP).find((k) => career.time.includes(k)) ?? '周三';
  const wd = WEEKDAY_MAP[weekday];
  const times = career.time.match(/(\d{1,2}):(\d{2})(?:\s*[-~至]\s*(\d{1,2}):(\d{2}))?/);
  const startHour = times ? Number(times[1]) : 19;
  const hasRange = Boolean(times && times[3]);
  const endHour = hasRange && times ? Number(times[3]) : startHour + 1;
  const startSlot = Math.max(1, Math.min(SLOT_TIMES.length, slotOfHour(startHour)));
  const endSlot = hasRange
    ? Math.max(startSlot, Math.min(SLOT_TIMES.length, slotOfHour(endHour)))
    : Math.min(SLOT_TIMES.length, startSlot + 1);
  /* 一次性宣讲绑定真实落点周：教学周写「第 N 周」，假期写「周次 YYYY-MM-DD」 */
  const todayWeekday = new Date().getDay() === 0 ? 7 : new Date().getDay();
  const targetDate = addDays(new Date(), (wd - todayWeekday + 7) % 7);
  const targetMonday = mondayOf(targetDate);
  const targetWeek = weekInfoOfMonday(targetMonday);
  const weeks =
    targetWeek.week !== null ? `第 ${targetWeek.week} 周` : `周次 ${formatIsoDate(targetMonday)}`;
  let saved = false;
  const ok = runMutation((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'timetable',
      campusId: career.campusId,
      userId: user.id,
      payload: {
        id: uid('t'),
        name: `${career.company} 宣讲会`,
        teacher: '企业 HR',
        weekday: wd,
        startSlot,
        endSlot,
        weeks,
        rawTime: career.time,
        location: career.place,
        slotType: 'career_talk',
        careerId: career.id,
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '宣讲会已加入课表', `${career.title} · ${career.time} · ${career.place}`, 'academic', career.id, '/timetable');
    const ach = unlock(db, user.id, 'career_linker');
    if (ach) {
      pushNotification(db, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
    saved = true;
  });
  if (!ok || !saved) return quotaFail();
  mirror('career-join', { careerId: career.id });
  return { ok: true, message: `已写入课表：${weekday}第 ${startSlot}-${endSlot} 节（${weeks}）` };
}

export function listResources(): (ResourceItem & { recordId: string })[] {
  return getRecordPayloads<ResourceItem>('resource');
}

/** 资料积分下载：下载方消耗 10 浪花，其中 20%（2 分）分成给上传者 */
export const RESOURCE_DOWNLOAD_COST = 10;
export const RESOURCE_UPLOADER_SHARE = 2;

export function downloadResource(recordId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可用浪花积分下载真题笔记' };
  const user = currentUser();
  const db = readDb();
  const rec = db.records.find((r) => r.id === recordId);
  if (!rec) return { ok: false, message: '资料不存在' };
  const payload = rec.payload as unknown as ResourceItem;
  const isMine = payload.uploader === user.name;
  if (!isMine && getPoints(user.id) < RESOURCE_DOWNLOAD_COST) {
    return { ok: false, message: `下载需 ${RESOURCE_DOWNLOAD_COST} 浪花，当前积分不足` };
  }
  /* 先触发真实文件下载，确认后再扣分与分成 */
  const downloaded = triggerResourceDownload({
    recordId,
    title: payload.title,
    ext: payload.type,
    course: payload.course,
    uploader: payload.uploader,
    content: payload.desc,
  });
  if (!downloaded) return { ok: false, message: '浏览器拦截了下载，请允许下载后重试' };
  let sharedTo = '';
  mutate((d) => {
    const target = d.records.find((r) => r.id === recordId);
    if (!target) return;
    const p = target.payload as unknown as ResourceItem;
    p.downloads = (p.downloads ?? 0) + 1;
    if (isMine) return;
    award(d, {
      userId: user.id,
      amount: -RESOURCE_DOWNLOAD_COST,
      reason: `下载资料「${p.title}」`,
      kind: 'activity',
      refId: recordId,
      campusId: user.homeCampusId,
    });
    const uploader = d.users.find((u) => u.name === p.uploader);
    if (uploader && uploader.id !== user.id) {
      award(d, {
        userId: uploader.id,
        amount: RESOURCE_UPLOADER_SHARE,
        reason: `资料「${p.title}」被下载，20% 分成`,
        kind: 'activity',
        refId: recordId,
      });
      pushNotification(
        d,
        uploader.id,
        '你的资料被下载',
        `「${p.title}」被 ${user.name} 下载，${RESOURCE_UPLOADER_SHARE} 分分成已到账。`,
        'academic',
        recordId,
        '/academics?tab=resources',
      );
      sharedTo = uploader.name;
    }
  });
  if (isMine) return { ok: true, message: '这是你上传的资料，可直接下载' };
  return {
    ok: true,
    message: sharedTo
      ? `已扣除 ${RESOURCE_DOWNLOAD_COST} 浪花，${RESOURCE_UPLOADER_SHARE} 分已分成给上传者 ${sharedTo}`
      : `已扣除 ${RESOURCE_DOWNLOAD_COST} 浪花，资料开始下载`,
  };
}

/* ------------------------------ 车辆 / 亲友入校报备 ------------------------------ */

/** 内部全量读取：仅本人与后勤审批端通过下方两个接口访问 */
function allGatePasses(campusId?: CampusId): (GatePass & { recordId: string })[] {
  return getRecordPayloads<GatePass>('gate_pass')
    .filter((p) => (campusId ? p.campusId === campusId : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 学生 / 教师个人端：仅返回本人报备单，游客返回空，绝不暴露他人隐私 */
export function listMyGatePasses(campusId?: CampusId): (GatePass & { recordId: string })[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return allGatePasses(campusId).filter((p) => p.applicantId === userId);
}

/** 后勤审批端：非 staff 返回空 */
export function listStaffGatePasses(campusId?: CampusId): (GatePass & { recordId: string })[] {
  if (isGuest() || currentUser().role !== 'staff') return [];
  return allGatePasses(campusId);
}

export function createGatePass(input: {
  campusId: CampusId;
  visitType: VisitType;
  name: string;
  plate?: string;
  reason: string;
  date: string;
  slot: string;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可提交入校报备' };
  if (!input.name.trim()) return { ok: false, message: '请填写访客姓名' };
  if (!input.date || input.date < localToday()) {
    return { ok: false, message: '入校日期不能为空，也不能早于今天' };
  }
  if (input.visitType !== '亲友步行入校' && !input.plate?.trim()) {
    return { ok: false, message: '车辆入校请填写车牌号' };
  }
  const user = currentUser();
  const pass: GatePass = {
    id: uid('gp'),
    campusId: input.campusId,
    visitType: input.visitType,
    name: input.name.trim(),
    plate: input.visitType === '亲友步行入校' ? undefined : input.plate?.trim() || undefined,
    reason: input.reason,
    date: input.date,
    slot: input.slot,
    status: '待审批',
    applicantId: user.id,
    applicantName: user.name,
    createdAt: new Date().toISOString(),
  };
  const saved = runMutation((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'gate_pass',
      campusId: input.campusId,
      userId: user.id,
      payload: pass as unknown as Record<string, unknown>,
      createdAt: pass.createdAt,
    });
  });
  if (!saved) return quotaFail();
  mirror('gate-pass', { passId: pass.id });
  logger.info('gate', `入校报备提交 ${pass.id}`);
  return { ok: true, message: '报备已提交，保卫处审批后会推送通行凭证' };
}

/** 后勤一键批准：仅待审批可操作，写入凭证码并给学生推送红点通知 */
export function approveGatePass(recordId: string): ActionResult {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '仅后勤服务端可审批入校报备' };
  let result: ActionResult = { ok: false, message: '报备单不存在' };
  const saved = runMutation((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'gate_pass');
    if (!rec) return;
    const pass = rec.payload as unknown as GatePass;
    if (pass.status !== '待审批') {
      result = { ok: false, message: '该报备已处理，不能重复审批' };
      return;
    }
    pass.status = '已批准';
    pass.code = `HP-${Date.now().toString().slice(-4)}${Array.from({ length: 2 }, () => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 36)]).join('')}`;
    pass.note = `${CAMPUS_NAME[pass.campusId]} · 请向门岗出示凭证与本人证件`;
    rec.payload = pass as unknown as Record<string, unknown>;
    pushNotification(
      db,
      pass.applicantId,
      '入校报备已批准',
      `${pass.name}（${pass.visitType}）${pass.date} ${pass.slot}，凭证码 ${pass.code}。`,
      'system',
      pass.id,
    );
    result = { ok: true, message: `已批准 · 凭证码 ${pass.code}` };
  });
  if (!saved) return quotaFail();
  if (result.ok) {
    mirror('gate-pass-approve', { recordId });
    logger.info('gate', `入校报备审批通过 ${recordId}`);
  }
  return result;
}

export const GATE_REJECT_REASONS = ['时段冲突', '信息待补充', '校门临时管控'] as const;

export function rejectGatePass(recordId: string, reason = '时段冲突'): ActionResult {
  if (currentUser().role !== 'staff') return { ok: false, message: '仅后勤服务端可审批入校报备' };
  const finalReason = GATE_REJECT_REASONS.includes(reason as (typeof GATE_REJECT_REASONS)[number])
    ? reason
    : GATE_REJECT_REASONS[0];
  let result: ActionResult = { ok: false, message: '报备单不存在' };
  const saved = runMutation((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'gate_pass');
    if (!rec) return;
    const pass = rec.payload as unknown as GatePass;
    if (pass.status !== '待审批') {
      result = { ok: false, message: '该报备已处理，不能重复审批' };
      return;
    }
    pass.status = '已驳回';
    pass.note = finalReason;
    rec.payload = pass as unknown as Record<string, unknown>;
    pushNotification(db, pass.applicantId, '入校报备未通过', `${pass.name}：${finalReason}`, 'system', pass.id);
    result = { ok: true, message: `已驳回并通知申请人（${finalReason}）` };
  });
  if (!saved) return quotaFail();
  return result;
}

/* ------------------------------ 班级群接龙 ------------------------------ */

export interface ClassGroupCheckin {
  id: string;
  groupName: string;
  title: string;
  need: number;
  confirmed: number;
  deadline: string;
  campusId: CampusId;
  confirmedBy?: string[];
}

export function listClassGroups(campusId?: CampusId): (ClassGroupCheckin & { recordId: string })[] {
  return getRecordPayloads<ClassGroupCheckin>('class_group')
    .filter((g) => (campusId ? g.campusId === campusId : true))
    .sort((a, b) => b.confirmed - a.confirmed);
}

/** 班导师或具备班级职务的班委才可发起班级通知 / 投票 / 接龙 */
export function canManageClass(user: User = currentUser()): boolean {
  return user.role === 'teacher' || Boolean(user.classDuty);
}

const RELAY_WEEKDAY: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 7, 天: 7 };

/** 解析接龙截止时间：已截止 / 今晚 / 明天 / 本周X / 下周X HH:mm */
function relayDeadlineMs(deadline: string): number | null {
  const text = (deadline || '').trim();
  if (!text) return null;
  if (text.includes('已截止')) return 0;
  const matched = text.match(/(今天|今晚|明天|本周([一二三四五六日天])|下周([一二三四五六日天]))?\s*(\d{1,2}):(\d{2})/);
  if (!matched) return null;
  const label = matched[1] ?? '';
  const hour = Number(matched[4]);
  const minute = Number(matched[5]);
  let base = new Date();
  base.setHours(0, 0, 0, 0);
  if (label === '明天') base = addDays(base, 1);
  else if (label.startsWith('本周') && matched[2]) base = addDays(mondayOf(base), RELAY_WEEKDAY[matched[2]] - 1);
  else if (label.startsWith('下周') && matched[3]) base = addDays(mondayOf(base), 7 + RELAY_WEEKDAY[matched[3]] - 1);
  base.setHours(hour, minute, 0, 0);
  return base.getTime();
}

/** 接龙是否已过截止时间 */
export function isRelayExpired(deadline: string): boolean {
  const ms = relayDeadlineMs(deadline);
  return ms !== null && ms <= Date.now();
}

/** 班级群接龙「收到确认」：确认人数 +1，并同步首页早报待确认数 */
export function confirmClassGroup(recordId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可确认班级群接龙' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '接龙不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'class_group');
    if (!rec) return;
    const group = rec.payload as unknown as ClassGroupCheckin;
    if (isRelayExpired(group.deadline)) {
      result = { ok: false, message: '该接龙已截止，无法继续确认' };
      return;
    }
    const groupWithMeta = group as ClassGroupCheckin & { confirmedBy?: string[] };
    const confirmedBy = groupWithMeta.confirmedBy ?? [];
    if (confirmedBy.includes(user.id)) {
      result = { ok: false, message: '你已确认过这条接龙' };
      return;
    }
    if (group.confirmed >= group.need) {
      result = { ok: false, message: '该接龙已全部确认' };
      return;
    }
    group.confirmed += 1;
    groupWithMeta.confirmedBy = [...confirmedBy, user.id];
    rec.payload = group as unknown as Record<string, unknown>;
    pushNotification(db, user.id, `已确认「${group.title}」`, `${group.groupName} · ${group.confirmed}/${group.need} 已确认`, 'system');
    result = { ok: true, message: '已确认，班级群接龙进度 +1' };
  });
  if (result.ok) {
    mirror('class-group-confirm', { recordId });
    logger.info('square', `班级群接龙确认 ${recordId}`);
  }
  return result;
}

/* ------------------------------ 班级群协作扩展 ------------------------------ */

/** 同班示例姓名：仅用于接龙名单展示，不含真实隐私数据 */
const CLASSMATE_POOL = [
  '陈禹', '林溪', '周唯', '沈知远', '许棠', '顾言', '苏念', '陆知遥', '程屿', '江晚',
  '许清和', '温言', '谢云舟', '唐棠', '宋清越', '韩沐', '叶清', '秦嘉', '方知有', '孟想',
  '魏来', '夏知微', '程星野', '林致远', '江南', '沈星河', '周予安', '顾清欢', '陆川', '许知意',
  '陈嘉树', '李归舟', '宋知夏', '王砚', '赵清川',
];

/** 接龙花名册：按 need 动态生成完整本班同学名单，池不足时补「同学 N」 */
export function classRelayRoster(
  group: { need: number; confirmed: number; confirmedBy?: string[] },
  userId?: string,
): { confirmedNames: string[]; unconfirmedNames: string[] } {
  const mine = !!userId && (group.confirmedBy ?? []).includes(userId);
  const fromPool = Math.max(0, Math.min(group.confirmed - (mine ? 1 : 0), group.need));
  const nameAt = (index: number) => CLASSMATE_POOL[index] ?? `同学${index + 1}`;
  const confirmedNames = Array.from({ length: fromPool }, (_, i) => nameAt(i));
  if (mine) confirmedNames.unshift('我');
  /* 本人未确认且接龙未满员时，未确认名单补入「我」，保证人数与 confirmed/need 真实吻合 */
  const includeMe = !!userId && !mine && group.confirmed < group.need;
  const rest = Math.max(0, Math.min(group.need - group.confirmed - (includeMe ? 1 : 0), 4));
  const unconfirmedNames = Array.from({ length: rest }, (_, i) => nameAt(fromPool + i));
  if (includeMe) unconfirmedNames.unshift('我');
  return { confirmedNames, unconfirmedNames };
}

export interface ClassVoteOption {
  id: string;
  label: string;
  count: number;
}

export interface ClassVoteResult {
  id: string;
  title: string;
  options: ClassVoteOption[];
  mine?: string;
}

const CLASS_VOTE = {
  id: 'vote_review',
  title: '期末答疑加课时间',
  options: [
    { id: 'wed', label: '周三 19:00', base: 9 },
    { id: 'thu', label: '周四 19:00', base: 6 },
    { id: 'sat', label: '周六 10:00', base: 4 },
  ],
};

interface ClassVoteCast {
  scope?: string;
  voteId?: string;
  optionId?: string;
  userId?: string;
  campusId?: CampusId;
}

interface ClassVoteDef {
  id: string;
  title: string;
  options: { id: string; label: string }[];
  creator: string;
  roleLabel: string;
  campusId?: CampusId;
  createdAt: string;
}

function classVoteCasts(db: ReturnType<typeof readDb>): ClassVoteCast[] {
  return db.records
    .filter((r) => r.kind === 'notification')
    .map((r) => r.payload as ClassVoteCast)
    .filter((p) => p.scope === 'class_vote');
}

function listClassVoteDefs(): ClassVoteDef[] {
  return readDb()
    .records.filter((r) => r.kind === 'notification')
    .map((r) => r.payload as unknown as ClassVoteDef & { scope?: string })
    .filter((p) => p.scope === 'class_vote_def')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 班级投票全量：内置轻投票 + 老师 / 同学发起的投票，按校区隔离 */
export function listClassVotes(campusId?: CampusId): ClassVoteResult[] {
  const db = readDb();
  const casts = classVoteCasts(db).filter((v) => !campusId || v.campusId === campusId);
  const userId = isGuest() ? undefined : currentUser().id;
  const builtin: ClassVoteResult = {
    id: CLASS_VOTE.id,
    title: CLASS_VOTE.title,
    mine: casts.find((v) => v.voteId === CLASS_VOTE.id && v.userId === userId)?.optionId,
    options: CLASS_VOTE.options.map((o) => ({
      id: o.id,
      label: o.label,
      count: o.base + casts.filter((v) => v.voteId === CLASS_VOTE.id && v.optionId === o.id).length,
    })),
  };
  const custom = listClassVoteDefs()
    .filter((def) => !campusId || def.campusId === campusId)
    .map((def) => ({
      id: def.id,
      title: def.title,
      mine: casts.find((v) => v.voteId === def.id && v.userId === userId)?.optionId,
      options: def.options.map((o) => ({
        id: o.id,
        label: o.label,
        count: casts.filter((v) => v.voteId === def.id && v.optionId === o.id).length,
      })),
    }));
  return [builtin, ...custom];
}

/** 班级轻投票：每人每个投票只能投一次，票数持久化递增 */
export function castClassVote(optionId: string, voteId = CLASS_VOTE.id, campusId?: CampusId): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可参与班级投票' };
  const user = currentUser();
  const vote = listClassVotes(campusId).find((v) => v.id === voteId);
  if (!vote) return { ok: false, message: '投票不存在' };
  if (!vote.options.some((o) => o.id === optionId)) return { ok: false, message: '投票选项不存在' };
  if (vote.mine) return { ok: false, message: '你已经投过票啦' };
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId,
      userId: user.id,
      payload: { scope: 'class_vote', voteId, optionId, userId: user.id, campusId },
      createdAt: new Date().toISOString(),
    });
  });
  return { ok: true, message: '投票成功，已同步班级群' };
}

/** 老师 / 同学发起新班级投票（2~3 个选项），并同步一条群聊提示 */
export function createClassVote(input: { campusId: CampusId; title: string; options: string[] }): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可以发起班级投票' };
  const user = currentUser();
  if (!canManageClass(user)) return { ok: false, message: '仅班导师与班委可以发起投票' };
  const title = input.title.trim();
  const options = input.options.map((o) => o.trim()).filter(Boolean);
  if (!title) return { ok: false, message: '请填写投票标题' };
  if (options.length < 2) return { ok: false, message: '至少需要 2 个投票选项' };
  const roleLabel = user.role === 'teacher' ? '班导师' : user.classDuty ?? '班委';
  const now = new Date().toISOString();
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_vote_def',
        id: uid('vote'),
        title,
        options: options.slice(0, 3).map((label, i) => ({ id: `o${i + 1}`, label })),
        creator: user.name,
        roleLabel,
        campusId: input.campusId,
        createdAt: now,
      },
      createdAt: now,
    });
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_chat',
        id: uid('cm'),
        author: user.name,
        roleLabel,
        campusId: input.campusId,
        content: `发起了班级投票「${title}」，快来投一票`,
        createdAt: now,
      },
      createdAt: now,
    });
  });
  mirror('class-vote-create', { title });
  logger.info('square', `发起班级投票 ${title}`);
  return { ok: true, message: '投票已发布，并同步到班级群聊' };
}

/** 老师 / 班委发起新接龙，并同步一条群聊提示 */
export function createClassRelay(input: { campusId: CampusId; title: string; deadline?: string }): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可以发起班级接龙' };
  const user = currentUser();
  if (!canManageClass(user)) return { ok: false, message: '仅班导师与班委可以发起接龙' };
  const title = input.title.trim();
  if (!title) return { ok: false, message: '请填写接龙标题' };
  const roleLabel = user.role === 'teacher' ? '班导师' : user.classDuty ?? '班委';
  const deadline = input.deadline?.trim() || '本周日 22:00';
  if (relayDeadlineMs(deadline) !== null && isRelayExpired(deadline)) {
    return { ok: false, message: '截止时间不能早于当前时间' };
  }
  const now = new Date().toISOString();
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'class_group',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        id: uid('cg'),
        groupName: CLASS_NAME[input.campusId],
        title,
        need: 36,
        confirmed: 0,
        deadline,
        campusId: input.campusId,
      },
      createdAt: now,
    });
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_chat',
        id: uid('cm'),
        author: user.name,
        roleLabel,
        campusId: input.campusId,
        content: `发起了班级接龙「${title}」，请于 ${deadline} 前确认`,
        createdAt: now,
      },
      createdAt: now,
    });
  });
  mirror('class-relay-create', { title });
  logger.info('square', `发起班级接龙 ${title}`);
  return { ok: true, message: '接龙已发起，并同步到班级群聊' };
}

/* ------------------------------ 班级群（通知 / 群聊 / 名录） ------------------------------ */

export interface ClassNotice {
  id: string;
  title: string;
  content: string;
  author: string;
  roleLabel: string;
  tag: '课程通知' | '班务通知' | '作业提醒';
  needReply: boolean;
  groupRecordId?: string;
  createdAt: string;
}

export interface ClassChatMessage {
  id: string;
  author: string;
  roleLabel: string;
  content: string;
  createdAt: string;
}

const CLASS_NAME: Record<CampusId, string> = {
  jiangning: '2024 级水利水电工程 2 班',
  xikanglu: '2024 级水文与水资源工程 1 班',
  changzhou: '2024 级智慧水利 1 班',
};

const CLASS_NOTICE_SEEDS: Omit<ClassNotice, 'createdAt'>[] = [
  {
    id: 'class-notice-1',
    title: '水力学课程调课与集中答疑安排',
    content: '本周四第 3-4 节调至周五第 5-6 节，地点不变；周四晚 19:00 在闻天馆 302 集中答疑。',
    author: '张教授',
    roleLabel: '班导师',
    tag: '课程通知',
    needReply: false,
  },
  {
    id: 'class-notice-2',
    title: '奖助学金材料提交与体测补测通知',
    content: '奖助学金材料请于本周五前交至班长；体测缺项同学周六上午在文体中心补测。',
    author: '李老师',
    roleLabel: '辅导员',
    tag: '班务通知',
    needReply: false,
  },
  {
    id: 'class-notice-3',
    title: '寒假离校安全登记',
    content: '请填写离校时间与去向，宿舍最后离开的同学负责断电关窗，注意旅途安全。',
    author: '李老师',
    roleLabel: '辅导员',
    tag: '班务通知',
    needReply: false,
  },
  {
    id: 'class-notice-4',
    title: '《水力学》大作业截止提醒',
    content: '课程大作业本周五 23:59 截止，提交至班级共享盘，文件命名「学号-姓名-水力学」。',
    author: '林溪',
    roleLabel: '学委',
    tag: '作业提醒',
    needReply: false,
  },
];

const CLASS_CHAT_SEEDS: Omit<ClassChatMessage, 'createdAt'>[] = [
  { id: 'chat-1', author: '张教授', roleLabel: '班导师', content: '课件已更新到班级共享盘，明晚答疑见。' },
  { id: 'chat-2', author: '李老师', roleLabel: '辅导员', content: '降温了，晚归的同学记得加件外套，注意安全。' },
  { id: 'chat-3', author: '林溪', roleLabel: '学委', content: '水力学作业第 3 题有同学要一起讨论吗？' },
  { id: 'chat-4', author: '陈禹', roleLabel: '班长', content: '离校登记表我置顶了，大家抽空填一下。' },
  { id: 'chat-5', author: '沈知远', roleLabel: '同学', content: '图书馆四楼今晚还有空位，冲。' },
];

export function classGroupName(campusId: CampusId): string {
  return CLASS_NAME[campusId];
}

const CLASS_META: Record<CampusId, { college: string; motto: string }> = {
  jiangning: { college: '水利水电学院', motto: '上善若水，笃学敦行' },
  xikanglu: { college: '水文水资源学院', motto: '河海不择细流，故能就其深' },
  changzhou: { college: '新能源学院', motto: '知行合一，向水而生' },
};

/** 班级基本信息：班级全称、学院、校区、人数与班训 */
export function classGroupMeta(campusId: CampusId): {
  name: string;
  college: string;
  campus: string;
  size: number;
  motto: string;
} {
  return { name: CLASS_NAME[campusId], campus: CAMPUS_NAME_SHORT(campusId), size: 36, ...CLASS_META[campusId] };
}

function classNoticeRecords(db: ReturnType<typeof readDb>) {
  return db.records
    .filter((r) => r.kind === 'notification')
    .map((r) => r.payload as unknown as ClassNotice & { scope?: string; campusId?: CampusId })
    .filter((p) => p.scope === 'class_notice');
}

export function listClassNotices(campusId: CampusId): ClassNotice[] {
  /* 只取本校区记录，绝不用浏览校区覆盖原记录 campusId */
  const published = classNoticeRecords(readDb())
    .filter((p) => p.campusId === campusId)
    .map((p) => p as ClassNotice);
  const base = CLASS_NOTICE_SEEDS.map((n, index) => ({
    ...n,
    createdAt: new Date(Date.now() - (index + 1) * 3600_000).toISOString(),
  }));
  return [...published, ...base];
}

export function publishClassNotice(input: {
  campusId: CampusId;
  title: string;
  content: string;
  tag: ClassNotice['tag'];
  needReply: boolean;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可发布班级通知' };
  const user = currentUser();
  if (!canManageClass(user)) return { ok: false, message: '仅班导师与班委可发布班级通知，同学请使用群聊互动' };
  const title = input.title.trim();
  if (!title) return { ok: false, message: '请填写通知标题' };
  const roleLabel = user.role === 'teacher' ? '班导师' : user.classDuty ?? '班委';
  let result: ActionResult = { ok: true, message: '班级通知已发布' };
  mutate((db) => {
    let groupRecordId: string | undefined;
    if (input.needReply) {
      const recordId = uid('rec');
      groupRecordId = recordId;
      db.records.unshift({
        id: recordId,
        kind: 'class_group',
        campusId: input.campusId,
        userId: user.id,
        payload: {
          id: uid('cg'),
          groupName: CLASS_NAME[input.campusId],
          title,
          need: 36,
          confirmed: 0,
          deadline: '本周五 22:00',
          campusId: input.campusId,
        },
        createdAt: new Date().toISOString(),
      });
    }
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_notice',
        id: uid('cn'),
        title,
        content: input.content.trim() || '详情见班级群。',
        author: user.name,
        roleLabel,
        tag: input.tag,
        needReply: input.needReply,
        groupRecordId,
        createdAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    });
    db.users
      .filter((u) => u.role === 'student' && u.homeCampusId === input.campusId)
      .forEach((u) => pushNotification(db, u.id, `班级通知 · ${roleLabel}`, title, 'academic', undefined, '/class-group'));
  });
  mirror('class-notice', { title });
  logger.info('square', `发布班级通知 ${title}`);
  return result;
}

export function listClassMessages(campusId: CampusId): ClassChatMessage[] {
  const saved = readDb()
    .records.filter((r) => r.kind === 'notification')
    .map((r) => r.payload as unknown as ClassChatMessage & { scope?: string; campusId?: CampusId })
    .filter((p) => p.scope === 'class_chat' && p.campusId === campusId);
  const base = CLASS_CHAT_SEEDS.map((m, index) => ({
    ...m,
    createdAt: new Date(Date.now() - (index + 2) * 900_000).toISOString(),
  }));
  return [...base, ...saved].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function sendClassMessage(campusId: CampusId, content: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后才能在班级群发言' };
  const text = content.trim();
  if (!text) return { ok: false, message: '说点什么再发送吧' };
  const user = currentUser();
  if (user.role !== 'student' && user.role !== 'teacher') return { ok: false, message: '仅本班师生可在班级群发言' };
  const roleLabel = user.role === 'teacher' ? '班导师' : '同学';
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId,
      userId: user.id,
      payload: {
        scope: 'class_chat',
        id: uid('cm'),
        author: user.name,
        roleLabel,
        campusId,
        content: text,
        createdAt: new Date().toISOString(),
      },
      createdAt: new Date().toISOString(),
    });
  });
  return { ok: true, message: '已发送' };
}

export interface ClassMember {
  name: string;
  roleLabel: string;
  detail: string;
}

export function listClassMembers(user: User): { teachers: ClassMember[]; classmates: ClassMember[] } {
  const isMe = user.role === 'teacher';
  return {
    teachers: [
      { name: isMe ? `${user.name}（我）` : '张教授', roleLabel: '班导师', detail: '水力学主讲 · 闻天馆 402 · 周三 19:00 答疑' },
      { name: '李老师', roleLabel: '辅导员', detail: '2024 级辅导员 · 行政楼 205 · 工作日全天' },
    ],
    classmates: [
      { name: '陈禹', roleLabel: '班长', detail: `3 号楼 412 · ${CAMPUS_NAME_SHORT(user.homeCampusId)}` },
      { name: '林溪', roleLabel: '学委', detail: '3 号楼 415 · 水力学课代表' },
      { name: '周唯', roleLabel: '团支书', detail: '5 号楼 208 · 团支部事务' },
      ...(user.role === 'student'
        ? [{ name: user.name, roleLabel: '同学', detail: `${user.dormBuilding} · 我` }]
        : []),
      { name: '沈知远', roleLabel: '同学', detail: '7 号楼 301' },
      { name: '许棠', roleLabel: '同学', detail: '7 号楼 305' },
      { name: '顾言', roleLabel: '同学', detail: '12 号楼 508' },
    ],
  };
}

export function CAMPUS_NAME_SHORT(id: CampusId): string {
  return id === 'jiangning' ? '江宁校区' : id === 'xikanglu' ? '西康路校区' : '常州校区';
}

/* ------------------------------ 班级群文件（内外严格隔离） ------------------------------ */

export type ClassFileCategory = '课程课件' | '班务表格' | '作业模板' | '复习资料';

export interface ClassFile {
  id: string;
  title: string;
  category: ClassFileCategory;
  ext: string;
  size?: number;
  uploader: string;
  roleLabel: string;
  createdAt: string;
}

/** 内置本班专属文件：每个校区各 3 份，仅在班级群文件内可见 */
const CLASS_FILE_SEEDS: Omit<ClassFile, 'id' | 'createdAt'>[] = [
  {
    title: '水力学第6章课堂补充例题.pdf',
    category: '课程课件',
    ext: 'pdf',
    uploader: '张教授',
    roleLabel: '班导师',
  },
  {
    title: '本班寒假离校去向安全登记表.xlsx',
    category: '班务表格',
    ext: 'xlsx',
    uploader: '李老师',
    roleLabel: '辅导员',
  },
  {
    title: '水力学实验二原始数据记录表.docx',
    category: '作业模板',
    ext: 'docx',
    uploader: '林溪',
    roleLabel: '学委',
  },
];

/**
 * 本班内部文件：只读取 payload.scope='class_file'，与全校公开资料库 kind='resource' 物理隔离，
 * 班级内上传的文件不会出现在学业页资料库，全校资料也不会混入本列表。
 */
export function listClassFiles(campusId: CampusId): ClassFile[] {
  const uploaded = readDb()
    .records.filter((r) => r.kind === 'notification')
    .map((r) => r.payload as unknown as ClassFile & { scope?: string; campusId?: CampusId })
    .filter((p) => p.scope === 'class_file' && p.campusId === campusId);
  const seeds = CLASS_FILE_SEEDS.map((f, index) => ({
    ...f,
    id: `${campusId}-class-file-${index + 1}`,
    createdAt: new Date(Date.now() - (index + 1) * 5 * 3600_000).toISOString(),
  }));
  return [...uploaded, ...seeds];
}

/** 上传本班文件：写入 class_file 记录（绝不写 kind='resource'），并同步一条群聊动态 */
export function uploadClassFile(input: {
  campusId: CampusId;
  title: string;
  category: ClassFileCategory;
  ext: string;
  size?: number;
}): ActionResult & { recordId?: string } {
  if (isGuest()) return { ok: false, message: '登录后可以上传本班文件' };
  const user = currentUser();
  if (user.role !== 'teacher' && user.role !== 'student') return { ok: false, message: '仅本班师生可以上传文件' };
  const title = input.title.trim();
  if (!title) return { ok: false, message: '请填写文件名称' };
  const roleLabel = user.role === 'teacher' ? '班导师' : '同学';
  const now = new Date().toISOString();
  const recordId = uid('rec');
  mutate((db) => {
    db.records.unshift({
      id: recordId,
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_file',
        id: uid('cf'),
        title,
        category: input.category,
        ext: input.ext,
        size: input.size,
        uploader: user.name,
        roleLabel,
        campusId: input.campusId,
        createdAt: now,
      },
      createdAt: now,
    });
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        scope: 'class_chat',
        id: uid('cm'),
        author: user.name,
        roleLabel,
        campusId: input.campusId,
        content: `上传了本班文件《${title}》`,
        createdAt: now,
      },
      createdAt: now,
    });
  });
  mirror('class-file-upload', { title });
  logger.info('square', `上传本班文件 ${title}`);
  return { ok: true, message: '已上传到本班群文件，仅本班师生可见', recordId };
}

export interface ExternalResourceBrief {
  id: string;
  title: string;
  course: string;
  type: string;
  downloads: number;
}

/** 班级外公开资料示例：仅在无真实全校资料时用于抽屉内引导，不代表本班文件 */
const EXTERNAL_RESOURCE_SEEDS: ExternalResourceBrief[] = [
  { id: 'ext-1', title: '水力学 2023-2024 期末真题（含答案）', course: '水力学', type: '真题', downloads: 328 },
  { id: 'ext-2', title: '水利工程概论 课堂笔记整理', course: '水利工程概论', type: '笔记', downloads: 214 },
  { id: 'ext-3', title: '高等数学 A 下册 公式速查表', course: '高等数学', type: '速查', downloads: 496 },
];

/** 班级外公开资料摘要：优先展示真实全校资料库前 3 条，仅作外链引导 */
export function listExternalResourceBriefs(): ExternalResourceBrief[] {
  const real = listResources()
    .slice(0, 3)
    .map((r) => ({ id: r.id, title: r.title, course: r.course, type: r.type, downloads: r.downloads }));
  return real.length ? real : EXTERNAL_RESOURCE_SEEDS;
}

/* ------------------------------ 班级群作业 ------------------------------ */

export interface ClassHomework {
  id: string;
  title: string;
  course: string;
  deadline: string;
}

const CLASS_HOMEWORK: ClassHomework[] = [
  { id: 'hw-hydro-big', title: '《水力学》课程大作业', course: '水力学', deadline: '本周五 23:59' },
  { id: 'hw-hydro-lab', title: '水力学实验二 原始数据记录', course: '水力学实验', deadline: '下周二 18:00' },
  { id: 'hw-intro-report', title: '《水利工程概论》读书报告', course: '水利工程概论', deadline: '下周日 22:00' },
];

/** 三项群作业错峰落入不同周次与星期节次，避免课表同格堆叠 */
const HOMEWORK_SLOT_PLAN: Record<
  string,
  { weekday: number; startSlot: number; endSlot: number; weekOffset: number }
> = {
  'hw-hydro-big': { weekday: 5, startSlot: 9, endSlot: 10, weekOffset: 0 },
  'hw-hydro-lab': { weekday: 2, startSlot: 7, endSlot: 8, weekOffset: 1 },
  'hw-intro-report': { weekday: 7, startSlot: 9, endSlot: 10, weekOffset: 1 },
};

function scheduledHomeworkIds(): string[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb()
    .records.filter((r) => r.kind === 'notification')
    .map((r) => r.payload as { scope?: string; homeworkId?: string; userId?: string })
    .filter((p) => p.scope === 'class_homework_done' && p.userId === userId)
    .map((p) => p.homeworkId ?? '');
}

/** 群作业汇总：逐项标注是否已转入个人课表 */
export function listClassHomework(): (ClassHomework & { scheduled: boolean })[] {
  const done = new Set(scheduledHomeworkIds());
  return CLASS_HOMEWORK.map((h) => ({ ...h, scheduled: done.has(h.id) }));
}

/** 群作业一键转入个人课表日程（幂等：已转入直接返回提示，不重复写课表） */
export function scheduleClassHomework(item: ClassHomework): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可转入课表日程' };
  if (scheduledHomeworkIds().includes(item.id)) return { ok: false, message: '该作业已加入课表' };
  const plan = HOMEWORK_SLOT_PLAN[item.id] ?? { weekday: 5, startSlot: 9, endSlot: 10, weekOffset: 0 };
  /* 落点日期决定真实周次：教学周写「第 N 周」，假期写「周次 YYYY-MM-DD」 */
  const target = addDays(mondayOf(new Date()), plan.weekOffset * 7 + (plan.weekday - 1));
  const targetMonday = mondayOf(target);
  const targetWeek = weekInfoOfMonday(targetMonday);
  const weeks =
    targetWeek.week !== null ? `第 ${targetWeek.week} 周` : `周次 ${formatIsoDate(targetMonday)}`;
  const user = currentUser();
  const now = new Date().toISOString();
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'timetable',
      campusId: user.homeCampusId,
      userId: user.id,
      payload: {
        id: uid('t'),
        name: item.title,
        teacher: '班级群',
        weekday: plan.weekday,
        startSlot: plan.startSlot,
        endSlot: plan.endSlot,
        weeks,
        location: '线上提交',
        slotType: 'exam',
      },
      createdAt: now,
    });
    db.records.unshift({
      id: uid('rec'),
      kind: 'notification',
      userId: user.id,
      payload: { scope: 'class_homework_done', homeworkId: item.id, userId: user.id },
      createdAt: now,
    });
    pushNotification(
      db,
      user.id,
      '作业已转入课表',
      `${item.title} · ${WEEKDAYS[plan.weekday - 1]}第 ${plan.startSlot}-${plan.endSlot} 节`,
      'academic',
      undefined,
      '/timetable',
    );
  });
  return {
    ok: true,
    message: `已加入课表（${WEEKDAYS[plan.weekday - 1]}第 ${plan.startSlot}-${plan.endSlot} 节）`,
  };
}

/* ------------------------------ 历史模拟面试 ------------------------------ */

export interface MockInterviewRecord {
  company: string;
  title: string;
  industry: string;
  score: number;
  highlight: string;
  advice: string;
  createdAt: string;
}

export function saveMockInterview(input: Omit<MockInterviewRecord, 'createdAt'>): void {
  const user = currentUser();
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'mock_interview',
      campusId: user.homeCampusId,
      userId: user.id,
      payload: { ...input, createdAt: new Date().toISOString() } as unknown as Record<string, unknown>,
      createdAt: new Date().toISOString(),
    });
  });
  logger.info('academic', '模拟面试结果已保存');
}

export function listMockInterviews(): (MockInterviewRecord & { recordId: string })[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb()
    .records.filter((r) => r.kind === 'mock_interview' && r.userId === userId)
    .map((r) => ({ ...(r.payload as object), recordId: r.id }) as MockInterviewRecord & { recordId: string })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function listAolan(): AolanReq[] {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb()
    .records.filter((r) => r.kind === 'aolan_req' && r.userId === userId)
    .map((r) => r.payload as unknown as AolanReq);
}

/** 空教室借用：复用奥蓝申请记录，进度在奥蓝门户「我的申请」实时可见 */
export function requestEmptyRoom(input: {
  campusId: CampusId;
  room: string;
  time: string;
  date?: string;
  people?: number;
  reason?: string;
  contact?: string;
  attachments?: AttachmentItem[];
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可申请借用空教室' };
  if (input.date && input.date < localToday()) return { ok: false, message: '借用日期不能早于今天' };
  const user = currentUser();
  const title = `${input.room} 借用申请`;
  const duplicated = readDb().records.some((r) => {
    if (r.kind !== 'aolan_req' || r.campusId !== input.campusId) return false;
    const p = r.payload as { title?: string; date?: string; time?: string; status?: string };
    return (
      p.title === title &&
      p.date === input.date &&
      p.time === input.time &&
      (p.status === '已受理' || p.status === '待审批')
    );
  });
  if (duplicated) return { ok: false, message: '同校区、同教室、同日期同时段已在申请中，可到奥蓝门户查看进度' };
  const detail = [
    input.date ? `日期 ${input.date}` : '',
    input.time,
    input.people ? `${input.people} 人` : '',
    input.reason ?? '',
    input.contact ? `联系方式 ${input.contact}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const saved = runMutation((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'aolan_req',
      campusId: input.campusId,
      userId: user.id,
      payload: {
        id: uid('al'),
        type: '空教室借用',
        title,
        status: '已受理',
        time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        note: `${detail} · 已推送至：教务处教室管理科 / 物业教室管理员`,
        date: input.date,
        slot: input.time,
        attachments: input.attachments ?? [],
        targetUserId: 'user_staff_1',
        targetName: '物业教室管理员',
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '空教室借用已受理', `${input.room} · ${input.time}，教室管理员会尽快确认`, 'academic', undefined, '/aolan');
    pushNotification(db, 'user_staff_1', '待审批 · 空教室借用', `${user.name} 申请 ${input.room} · ${detail}`, 'academic', undefined, '/aolan');
  });
  if (!saved) return quotaFail();
  mirror('aolan-room', { room: input.room });
  logger.info('academic', `空教室借用申请 ${input.room}`);
  return { ok: true, message: '借用申请已提交，已推送至教务处与物业教室管理员' };
}

/** 奥蓝通用表单：请假 / 盖章报销 / 奖助学金等，note 内注明定向推送对象 */
export function submitAolanForm(input: {
  type: string;
  title: string;
  note: string;
  campusId?: CampusId;
  attachments?: AttachmentItem[];
  targetUserId?: string;
  targetName?: string;
}): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可在线办理' };
  const user = currentUser();
  const target =
    input.targetUserId && input.targetName
      ? { id: input.targetUserId, name: input.targetName }
      : input.type === '请假审批'
        ? { id: 'user_teacher_1', name: '班主任 张教授' }
        : input.type === '奖助学金'
          ? { id: 'user_teacher_1', name: '学院学工办评审' }
          : input.type === '盖章与报销' && /财务/.test(input.note)
            ? { id: 'user_staff_1', name: '财务报销审核员' }
            : input.type === '盖章与报销'
              ? { id: 'user_teacher_1', name: '学院教务秘书' }
              : { id: 'user_staff_1', name: '后勤服务端' };
  let result: ActionResult = { ok: true, message: `${input.type}已提交，可在「我的申请」查看进度` };
  const saved = runMutation((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'aolan_req',
      campusId: input.campusId ?? user.homeCampusId,
      userId: user.id,
      payload: {
        id: uid('al'),
        type: input.type,
        title: input.title,
        status: '已受理',
        time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        note: input.note,
        attachments: input.attachments ?? [],
        targetUserId: target.id,
        targetName: target.name,
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, `${input.type}已受理`, input.note, 'academic', undefined, '/aolan');
    pushNotification(db, target.id, `待审批 · ${input.type}`, `${user.name}：${input.title}`, 'academic', undefined, '/aolan');
  });
  if (!saved) return quotaFail();
  mirror('aolan-form', { type: input.type });
  logger.info('academic', `奥蓝表单提交 ${input.type}`);
  return result;
}

export interface AolanApprovalItem {
  recordId: string;
  applicantId: string;
  applicantName: string;
  type: string;
  title: string;
  note: string;
  attachments: AttachmentItem[];
  campusId?: CampusId;
  createdAt: string;
}

/** 教师 / 后勤待办：仅返回推送给当前身份（或本角色）的已受理申请 */
export function listPendingAolanRequests(role: RoleId, campusId?: CampusId): AolanApprovalItem[] {
  if (isGuest()) return [];
  const targetId = role === 'teacher' ? 'user_teacher_1' : role === 'staff' ? 'user_staff_1' : '';
  if (!targetId) return [];
  const db = readDb();
  const items: AolanApprovalItem[] = [];
  db.records.forEach((r) => {
    if (r.kind !== 'aolan_req') return;
    if (campusId && r.campusId !== campusId) return;
    const payload = r.payload as unknown as AolanReq & { targetUserId?: string; status?: string };
    if (payload.status !== '已受理') return;
    /* 空教室借用统一保留在工作台专属审批卡，避免重复审批入口 */
    if (payload.type === '空教室借用') return;
    if (payload.targetUserId && payload.targetUserId !== targetId) return;
    if (!payload.targetUserId && role !== 'staff') return;
    items.push({
      recordId: r.id,
      applicantId: r.userId ?? '',
      applicantName: db.users.find((u) => u.id === r.userId)?.name ?? '同学',
      type: payload.type ?? '奥蓝事务',
      title: payload.title ?? '申请',
      note: payload.note ?? '',
      attachments: payload.attachments ?? [],
      campusId: r.campusId,
      createdAt: r.createdAt,
    });
  });
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 教师 / 后勤审批奥蓝申请：更新学生端状态并回推结果通知 */
export function reviewAolanRequest(recordId: string, approved: boolean, replyNote?: string): ActionResult {
  const role = currentRole();
  if (role !== 'teacher' && role !== 'staff') return { ok: false, message: '仅教师或后勤可审批奥蓝事务' };
  const targetId = role === 'teacher' ? 'user_teacher_1' : 'user_staff_1';
  let result: ActionResult = { ok: false, message: '申请不存在或已处理' };
  const saved = runMutation((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'aolan_req');
    if (!rec) return;
    const payload = rec.payload as unknown as AolanReq & { targetUserId?: string; status?: string };
    if (payload.status !== '已受理') return;
    if (payload.targetUserId && payload.targetUserId !== targetId) return;
    payload.status = approved ? '已完成' : '已驳回';
    payload.note = `${payload.note} · ${approved ? '审批已通过' : `审批驳回${replyNote ? `：${replyNote}` : ''}`}`;
    rec.payload = payload as unknown as Record<string, unknown>;
    if (rec.userId) {
      pushNotification(
        db,
        rec.userId,
        approved ? `${payload.type}已通过` : `${payload.type}已驳回`,
        `${payload.title} · ${approved ? '请按申请内容执行' : replyNote || '请补充材料后重新提交'}`,
        'academic',
        recordId,
      );
    }
    result = { ok: true, message: approved ? '已批准并通知申请人' : '已驳回并通知申请人' };
  });
  if (!saved) return quotaFail();
  return result;
}

/* ------------------------------ 空教室借用审批 ------------------------------ */

export interface RoomRequestItem {
  recordId: string;
  campusId?: CampusId;
  room: string;
  note: string;
  applicant: string;
  status: string;
  createdAt: string;
}

/** 待审批的空教室借用申请（复用 CampusRecord，不新增表） */
export function listPendingRoomRequests(campusId?: CampusId): RoomRequestItem[] {
  if (isGuest()) return [];
  const db = readDb();
  const items: RoomRequestItem[] = [];
  db.records.forEach((r) => {
    if (r.kind !== 'aolan_req') return;
    if (campusId && r.campusId !== campusId) return;
    const payload = r.payload as { type?: string; title?: string; status?: string; note?: string };
    if (payload.type !== '空教室借用') return;
    const status = payload.status ?? '已受理';
    if (status !== '已受理' && status !== '待审批') return;
    items.push({
      recordId: r.id,
      campusId: r.campusId,
      room: (payload.title ?? '空教室').replace(' 借用申请', ''),
      note: payload.note ?? '',
      applicant: db.users.find((u) => u.id === r.userId)?.name ?? '同学',
      status,
      createdAt: r.createdAt,
    });
  });
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** 一键批准 / 驳回：更新奥蓝申请状态并回推申请人通知 */
export function reviewRoomRequest(recordId: string, approved: boolean): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可审批空教室借用' };
  let result: ActionResult = { ok: false, message: '申请不存在或已处理' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'aolan_req');
    if (!rec) return;
    const payload = rec.payload as { type?: string; title?: string; status?: string; note?: string };
    if (payload.type !== '空教室借用') return;
    if (payload.status === '已完成' || payload.status === '已驳回') {
      result = { ok: false, message: '该申请已处理过了' };
      return;
    }
    payload.status = approved ? '已完成' : '已驳回';
    payload.note = approved ? '教室管理员已批准，请按时使用并保持整洁' : '教室管理员已驳回，请调整时间后重新申请';
    rec.payload = payload as unknown as Record<string, unknown>;
    if (rec.userId) {
      pushNotification(
        db,
        rec.userId,
        approved ? '空教室借用已批准' : '空教室借用已驳回',
        `${payload.title ?? '借用申请'} · ${payload.note}`,
        'academic',
        recordId,
      );
    }
    result = {
      ok: true,
      message: approved ? '已批准借用，已通知申请人' : '已驳回申请，已通知申请人',
    };
  });
  if (result.ok) {
    mirror('aolan-review', { recordId, approved });
    logger.info('academic', `空教室借用审批 ${recordId} ${approved ? '批准' : '驳回'}`);
  }
  return result;
}

/* ------------------------------ 校级 / 院级公告 ------------------------------ */

export interface CampusNotice {
  id: string;
  title: string;
  dept: string;
  campusId: CampusId;
  createdAt: string;
}

/** 两条常驻校级公告，作为无发布记录时的静态兜底 */
const BASE_CAMPUS_NOTICES: Omit<CampusNotice, 'campusId'>[] = [
  {
    id: 'notice-jwc',
    title: '教务处：期末考试周安排与缓考申请通道已开放',
    dept: '河海大学教务处',
    createdAt: '2026-12-12T08:30:00.000Z',
  },
  {
    id: 'notice-hqc',
    title: '后勤保障处：冬季宿舍用电安全检查与违规电器自查通知',
    dept: '后勤保障处',
    createdAt: '2026-12-13T10:00:00.000Z',
  },
];

export function listCampusNotices(campusId: CampusId): CampusNotice[] {
  const published = readDb()
    .records.filter((r) => r.kind === 'dorm_notice' && r.campusId === campusId)
    .map((r) => {
      const p = r.payload as { noticeType?: string; title?: string; dept?: string; createdAt?: string };
      if (p.noticeType !== 'campus' || !p.title) return null;
      return {
        id: `notice-campus-${r.id}`,
        title: p.title,
        dept: p.dept || '教务处',
        campusId,
        /* 保留记录真实发布时间，展示时不再每次渲染生成新时间 */
        createdAt: p.createdAt || r.createdAt,
      };
    })
    .filter((n): n is CampusNotice => Boolean(n));
  return [...published, ...BASE_CAMPUS_NOTICES.map((n) => ({ ...n, campusId }))];
}

/** 仅教师可发布院级教学通知，发布后向本校区学生推送学业红点 */
export function publishCampusNotice(input: { campusId: CampusId; title: string; dept: string }): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可发布院级通知' };
  const user = currentUser();
  if (user.role !== 'teacher') return { ok: false, message: '仅教师可发布院级教学通知' };
  const title = input.title.trim();
  if (!title) return { ok: false, message: '请填写通知标题' };
  const dept = input.dept.trim() || '教务处';
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'dorm_notice',
      campusId: input.campusId,
      userId: user.id,
      payload: { noticeType: 'campus', title, dept, createdAt: new Date().toISOString() },
      createdAt: new Date().toISOString(),
    });
    db.users
      .filter((u) => u.role === 'student' && u.homeCampusId === input.campusId)
      .forEach((u) => pushNotification(db, u.id, `院级通知 · ${dept}`, title, 'academic'));
  });
  mirror('campus-notice', { title });
  logger.info('academic', `发布院级通知 ${title}`);
  return { ok: true, message: '院级通知已发布，本校区同学已收到提醒' };
}

/* ------------------------------ 第二课堂素拓与体测 ------------------------------ */

export interface ExtracurricularStat {
  credits: number;
  target: number;
  base: number;
  clubCount: number;
  guideCount: number;
  fitness: { term: string; score: number; level: string; passed: boolean };
}

/** 素拓学分 = 基础认定 + 社团活动打卡 + 通关攻略，实时累加，毕业要求 4.0 分 */
export function getExtracurricular(): ExtracurricularStat {
  const db = readDb();
  const user = currentUser();
  const base = 2;
  const clubCount = isGuest()
    ? 0
    : db.clubs.filter((c) => (c.activity.checkedIn ?? []).includes(user.id)).length;
  const guideCount = isGuest()
    ? 0
    : db.courses.reduce((n, c) => n + c.guides.filter((g) => g.authorId === user.id).length, 0);
  const credits = Math.min(4, Number((base + clubCount * 0.4 + guideCount * 0.2).toFixed(1)));
  return {
    credits,
    target: 4,
    base,
    clubCount,
    guideCount,
    fitness: { term: '2025-2026 学年', score: 84, level: '良好', passed: true },
  };
}

/* ------------------------------ 帖子置顶卡 ------------------------------ */

interface TopCardPayload {
  status?: string;
  title?: string;
  postId?: string;
  pinnedUntil?: string;
}

/** 可用置顶卡张数（福利券包中待核销） */
export function countTopCards(userId = currentUser().id): number {
  return readDb().records.filter(
    (r) =>
      r.kind === 'welfare_redeem' &&
      r.userId === userId &&
      (r.payload as TopCardPayload).status === '待核销' &&
      String((r.payload as TopCardPayload).title ?? '').includes('置顶'),
  ).length;
}

/** 当前仍在 24 小时置顶有效期内的帖子 */
export function pinnedPostIds(now = Date.now()): string[] {
  return readDb()
    .records.filter((r) => r.kind === 'welfare_redeem')
    .map((r) => r.payload as TopCardPayload)
    .filter((p) => p.postId && p.pinnedUntil && new Date(p.pinnedUntil).getTime() > now)
    .map((p) => p.postId as string);
}

/** 在帖子详情一键核销置顶卡：券转为已核销并写入 24 小时曝光截止时间 */
export function useTopCardForPost(postId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可核销置顶卡' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '暂无可用的置顶卡，可到福利商城兑换' };
  mutate((db) => {
    const rec = db.records.find(
      (r) =>
        r.kind === 'welfare_redeem' &&
        r.userId === user.id &&
        (r.payload as TopCardPayload).status === '待核销' &&
        String((r.payload as TopCardPayload).title ?? '').includes('置顶'),
    );
    if (!rec) return;
    const payload = rec.payload as TopCardPayload;
    payload.status = '已核销';
    payload.postId = postId;
    payload.pinnedUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    rec.payload = payload as unknown as Record<string, unknown>;
    pushNotification(db, user.id, '置顶卡已核销', '该内容将在频道顶部曝光 24 小时', 'welfare');
    result = { ok: true, message: '置顶卡已核销，本条内容 24 小时内优先展示' };
  });
  if (result.ok) mirror('top-card', { postId });
  return result;
}

/* ------------------------------ 宿舍自助微提醒 ------------------------------ */

/** 洗衣机空机 / 洗完未取的匿名温和提醒（仅站内提示，不暴露任何同学信息） */
export function sendDormReminder(mode: 'empty' | 'left'): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可设置提醒' };
  const user = currentUser();
  const meta =
    mode === 'empty'
      ? { title: '空机提醒已开启', body: '洗衣房出现空闲机器时，会第一时间在这里提醒你', message: '已开启空机提醒，有空机就会通知你' }
      : { title: '已发出温和提醒', body: '已匿名提醒洗衣房的同学尽快取走衣物，不会显示你的任何信息', message: '已匿名发出温和提醒' };
  mutate((db) => {
    pushNotification(db, user.id, meta.title, meta.body, 'dorm');
  });
  return { ok: true, message: meta.message };
}

/* ------------------------------ 福利商城 ------------------------------ */

export function listWelfare(): WelfareItem[] {
  return readDb().welfare;
}

export function getWeeklyPoints(): number {
  if (isGuest()) return 0;
  const userId = currentUser().id;
  const since = startOfToday() - 6 * 24 * 60 * 60 * 1000;
  return readDb()
    .pointLogs.filter((p) => p.userId === userId && new Date(p.createdAt).getTime() >= since && p.amount > 0)
    .reduce((s, p) => s + p.amount, 0);
}

export function redeemWelfare(itemId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可兑换福利' };
  const db = readDb();
  const item = db.welfare.find((w) => w.id === itemId);
  if (!item) return { ok: false, message: '福利不存在' };
  if (item.stock <= 0) return { ok: false, message: '该福利已兑完，看看其他专区吧' };
  if (item.effect === 'skin' && typeof item.skinId === 'number') {
    if (readAssets(db, user.id).skins.includes(item.skinId)) {
      return { ok: false, message: '你已拥有该海宝皮肤，无需重复兑换' };
    }
  }
  if (getPoints(user.id) < item.points) {
    return { ok: false, message: `浪花积分不足，还差 ${item.points - getPoints(user.id)} 分` };
  }
  const saved = runMutation((d) => {
    const target = d.welfare.find((w) => w.id === itemId);
    if (!target) return;
    target.stock -= 1;
    award(d, {
      userId: user.id,
      amount: -item.points,
      reason: `兑换福利「${item.title}」`,
      kind: 'welfare',
      refId: itemId,
      campusId: user.homeCampusId,
    });
    d.records.unshift({
      id: uid('rec'),
      kind: 'welfare_redeem',
      campusId: user.homeCampusId,
      userId: user.id,
      payload: { itemId, title: item.title, points: item.points, status: '待核销', code: `SZZ-${Math.random().toString(36).slice(2, 8).toUpperCase()}` },
      createdAt: new Date().toISOString(),
    });
    if (item.effect === 'skin' && typeof item.skinId === 'number') {
      const assets = assetsOf(d, user.id);
      if (!assets.skins.includes(item.skinId)) assets.skins.push(item.skinId);
    }
    pushNotification(d, user.id, '兑换成功', `「${item.title}」已发放，核销码见福利券包。`, 'welfare', itemId);
  });
  if (!saved) return quotaFail();
  mirror('welfare-redeem', { itemId });
  logger.info('welfare', `兑换福利 ${item.title}`);
  return { ok: true, message: `兑换成功，已扣除 ${item.points} 浪花积分` };
}

export function listRedemptions() {
  if (isGuest()) return [];
  const userId = currentUser().id;
  return readDb().records.filter((r) => r.kind === 'welfare_redeem' && r.userId === userId);
}

/** 免费打印券：可用张数（兑换后未核销） */
export function countPrintCoupons(userId = currentUser().id): number {
  return readDb().records.filter(
    (r) =>
      r.kind === 'welfare_redeem' &&
      r.userId === userId &&
      (r.payload as { status?: string }).status === '待核销' &&
      String((r.payload as { title?: string }).title ?? '').includes('打印'),
  ).length;
}

/** 云打印下单时核销一张免费打印券 */
export function usePrintCoupon(userId = currentUser().id): boolean {
  let used = false;
  mutate((db) => {
    const rec = db.records.find(
      (r) =>
        r.kind === 'welfare_redeem' &&
        r.userId === userId &&
        (r.payload as { status?: string }).status === '待核销' &&
        String((r.payload as { title?: string }).title ?? '').includes('打印'),
    );
    if (!rec) return;
    (rec.payload as { status?: string }).status = '已核销';
    used = true;
  });
  if (used) logger.info('welfare', '免费打印券已核销');
  return used;
}

export function listSkins(): number[] {
  if (isGuest()) return [0];
  return readAssets(readDb(), currentUser().id).skins;
}

export function getDorm(): DormInfo {
  return readDb().dorm;
}

export function payDormBill(billId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可缴纳宿舍电费' };
  if (currentUser().role !== 'student') return { ok: false, message: '宿舍电费仅学生本人可查看与缴纳' };
  const db = readDb();
  const bill = db.dorm.bills.find((b) => b.id === billId);
  if (!bill) return { ok: false, message: '账单不存在' };
  if (bill.paid) return { ok: false, message: '该账单已缴费' };
  if (db.dorm.balance < bill.total) return { ok: false, message: `余额不足，还差 ¥${(bill.total - db.dorm.balance).toFixed(1)}` };
  const saved = runMutation((d) => {
    const target = d.dorm.bills.find((b) => b.id === billId);
    if (!target) return;
    target.paid = true;
    d.dorm.balance = Math.round((d.dorm.balance - target.total) * 10) / 10;
    d.records.unshift({
      id: uid('rec'),
      kind: 'shop_order',
      campusId: d.dorm.campusId,
      userId: currentUser().id,
      payload: { title: `宿舍电费缴费 ${target.month}`, price: target.total, status: '已缴费' },
      createdAt: new Date().toISOString(),
    });
    pushNotification(d, currentUser().id, '宿舍电费缴费成功', `${target.month} 电费账单 ¥${target.total} 已缴清。`, 'system');
  });
  if (!saved) return quotaFail();
  return { ok: true, message: '宿舍电费缴费成功' };
}

export function rechargeDorm(amount: number): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可充值宿舍电费' };
  if (currentUser().role !== 'student') return { ok: false, message: '宿舍电费仅学生本人可查看与充值' };
  const value = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(value) || value < 1) return { ok: false, message: '单次充值金额不少于 1 元' };
  if (value > 2000) return { ok: false, message: '单次充值金额不超过 2000 元' };
  const saved = runMutation((d) => {
    d.dorm.balance = Math.round((d.dorm.balance + value) * 100) / 100;
    d.records.unshift({
      id: uid('rec'),
      kind: 'shop_order',
      campusId: d.dorm.campusId,
      userId: currentUser().id,
      payload: { title: '宿舍电费充值', price: value, status: '已到账' },
      createdAt: new Date().toISOString(),
    });
  });
  if (!saved) return quotaFail();
  return { ok: true, message: `充值成功，当前电费余额 ¥${(readDb().dorm.balance).toFixed(2)}` };
}

/* ------------------------------ 地图印章与海宝 ------------------------------ */

export function listStamps() {
  const db = readDb();
  const lit = isGuest() ? [] : readAssets(db, currentUser().id).stamps;
  return STAMPS.map((s) => ({ ...s, lit: lit.includes(s.id) }));
}

export function lightStamp(stampId: string): { ok: boolean; message: string; achievement?: Achievement } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可点亮文化印章' };
  const db = readDb();
  const assets = readAssets(db, user.id);
  if (assets.stamps.includes(stampId)) return { ok: false, message: '这枚印章已经点亮啦' };
  const stamp = STAMPS.find((s) => s.id === stampId);
  if (!stamp) return { ok: false, message: '印章不存在' };
  let achievement: Achievement | undefined;
  const saved = runMutation((d) => {
    const mine = assetsOf(d, user.id);
    mine.stamps.push(stampId);
    award(d, {
      userId: user.id,
      amount: stamp.points,
      reason: `点亮地标印章 · ${stamp.name}`,
      kind: 'stamp',
      campusId: stamp.campusId,
      refId: stampId,
    });
    pushNotification(d, user.id, `点亮「${stamp.name}」`, stamp.desc, 'system', stampId);
    if (mine.stamps.length >= STAMPS.length) {
      const ach = unlock(d, user.id, 'stamp_master');
      if (ach) achievement = ach;
    }
  });
  if (!saved) return { ok: false, message: QUOTA_ERROR_MESSAGE };
  mirror('stamp-light', { stampId });
  return {
    ok: true,
    message: `印章点亮成功，浪花 +${stamp.points} ·「${stamp.motto}」`,
    achievement,
  };
}

export function setHaiBaoSkin(skin: number): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可保存海宝换装，请先完成认证' };
  const user = currentUser();
  /* 皮肤归属强校验：未解锁皮肤一律拒绝，绝不自动免费解锁 */
  if (skin !== 0 && !readAssets(readDb(), user.id).skins.includes(skin)) {
    return { ok: false, message: '该皮肤尚未解锁，请先到福利商城兑换' };
  }
  const saved = runMutation((db) => {
    db.users.forEach((u) => {
      if (u.id === db.session.userId) u.avatarSkin = skin;
    });
  });
  if (!saved) return quotaFail();
  return { ok: true, message: '海宝皮肤已保存' };
}

/* ------------------------------ 搜索与榜单 ------------------------------ */

export function searchAll(query: string, campusId: CampusId): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const db = readDb();
  const hits: SearchHit[] = [];
  const match = (s: string) => s.toLowerCase().includes(q);

  if (/自选菜|菜牌|今日菜|吃什么/.test(q)) {
    return db.dishes
      .filter((d) => d.campusId === campusId)
      .slice(0, 8)
      .map((d) => ({
        id: d.id,
        title: d.name,
        subtitle: `${db.canteens.find((c) => c.id === d.canteenId)?.name ?? ''} · ¥${d.price} · 热度 ${d.heat}`,
        group: '今日自选菜',
        route: '/canteen/self-select',
        campusId,
        icon: 'chef',
      }));
  }

  if (/余座|自习|占座/.test(q)) {
    return [
      {
        id: 'seat-entry',
        title: '图书馆 AI 余座',
        subtitle: `${CAMPUS_GEO[campusId].name} · 实时余位预测`,
        group: '自习余位',
        route: '/study-seats',
        campusId,
        icon: 'armchair',
      },
      {
        id: 'map-entry',
        title: '互动地图找自习点',
        subtitle: '三校区 9 大标志性地标',
        group: '互动地图',
        route: '/campus-map',
        campusId,
        icon: 'map',
      },
    ];
  }

  if (/杂志社|联名|文创/.test(q)) {
    return db.welfare
      .filter((w) => w.zone === 'magazine' || w.brand.includes('杂志社'))
      .map((w) => ({
        id: w.id,
        title: w.title,
        subtitle: `${w.brand} · ${w.points} 浪花积分兑换`,
        group: '河海杂志社联名',
        route: '/welfare',
        icon: 'gift',
      }));
  }

  if (/校巴|班车|拼车|校车/.test(q)) {
    return [
      {
        id: 'bus-entry',
        title: '跨校区校巴实时倒计时',
        subtitle: '江宁 / 西康路 / 常州 三校互通',
        group: '校巴拼车',
        route: '/transport',
        campusId,
        icon: 'bus',
      },
    ];
  }

  db.canteens.forEach((c) => {
    if (match(c.name) || match(c.hotDish)) {
      hits.push({
        id: c.id,
        title: c.name,
        subtitle: `${CAMPUS_GEO[c.campusId].name} · 今日热菜 ${c.hotDish}`,
        group: '食堂',
        route: `/canteen?canteen=${c.id}`,
        campusId: c.campusId,
        icon: 'utensils',
      });
    }
  });
  db.dishes.forEach((d) => {
    if (match(d.name)) {
      const canteen = db.canteens.find((c) => c.id === d.canteenId);
      hits.push({
        id: d.id,
        title: d.name,
        subtitle: `${CAMPUS_GEO[d.campusId].name} · ${canteen?.name ?? ''} · ¥${d.price}`,
        group: '自选菜牌',
        route: '/canteen/self-select',
        campusId: d.campusId,
        icon: 'chef',
      });
    }
  });
  db.courses.forEach((c) => {
    if (match(c.name) || match(c.teacher)) {
      hits.push({
        id: c.id,
        title: c.name,
        subtitle: `${c.teacher} · ${c.code} · 三校区共享`,
        group: '课程百科',
        route: '/academics?tab=courses',
        icon: 'book',
      });
    }
  });
  db.clubs.forEach((c) => {
    if (match(c.name) || c.tags.some(match)) {
      hits.push({
        id: c.id,
        title: c.name,
        subtitle: `${CAMPUS_GEO[c.campusId].name} · ${c.badge}`,
        group: '社团',
        route: '/square?tab=clubs',
        campusId: c.campusId,
        icon: 'sparkles',
      });
    }
  });
  db.marketItems.forEach((m) => {
    if (m.status === 'on' && match(m.title)) {
      hits.push({
        id: m.id,
        title: m.title,
        subtitle: `${CAMPUS_GEO[m.campusId].name} · ¥${m.price}`,
        group: m.kind === 'shop' ? '校内商店' : '二手集市',
        route: m.kind === 'shop' ? `/market?tab=shop&store=${m.storeId ?? ''}` : '/market?tab=secondhand',
        campusId: m.campusId,
        icon: 'shopping',
      });
    }
  });
  db.posts.forEach((p) => {
    if (match(p.title) || match(p.content)) {
      hits.push({
        id: p.id,
        title: p.title,
        subtitle: `${CAMPUS_GEO[p.campusId].name} · ${displayNameOf(p)}`,
        group: '广场',
        route: '/square',
        campusId: p.campusId,
        icon: 'message',
      });
    }
  });
  db.welfare.forEach((w) => {
    if (match(w.title) || match(w.brand)) {
      hits.push({
        id: w.id,
        title: w.title,
        subtitle: `${w.brand} · ${w.points} 浪花`,
        group: '福利商城',
        route: `/welfare?zone=${w.zone}`,
        icon: 'gift',
      });
    }
  });
  CAMPUS_GEO[campusId].landmarks.forEach((l) => {
    if (match(l.name)) {
      hits.push({
        id: l.id,
        title: l.name,
        subtitle: `${CAMPUS_GEO[campusId].name} · 校园地标`,
        group: '互动地图',
        route: '/campus-map',
        campusId,
        icon: 'map',
      });
    }
  });

  return hits.sort((a, b) => {
    const ac = a.campusId === campusId ? 0 : 1;
    const bc = b.campusId === campusId ? 0 : 1;
    return ac - bc;
  }).slice(0, 24);
}

export function dormRanking(campusId: CampusId): { rank: number; building: string; points: number }[] {
  const db = readDb();
  const weekStart = startOfToday() - 6 * 24 * 60 * 60 * 1000;
  const dorms = CAMPUS_GEO[campusId].dorms.slice(0, 14);
  const rows = dorms.map((building, idx) => {
    const seedScore = 120 + ((building.length * 137 + idx * 89) % 460);
    const real = db.pointLogs
      .filter(
        (p) =>
          new Date(p.createdAt).getTime() >= weekStart &&
          p.amount > 0 &&
          p.campusId === campusId &&
          db.users.find((u) => u.id === p.userId)?.dormBuilding === building,
      )
      .reduce((s, p) => s + p.amount, 0);
    return { building, points: seedScore + real };
  });
  return rows
    .sort((a, b) => b.points - a.points)
    .map((r, i) => ({ rank: i + 1, ...r }));
}

/* ------------------------------ 重置 ------------------------------ */

export function resetAllData() {
  const fresh = resetDb();
  persist(fresh);
  logger.warn('db', '评委一键恢复初始演示数据');
  mirror('reset', {});
}

export function getRawDb() {
  return readDb();
}
