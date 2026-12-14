/**
 * 全站唯一数据访问层：localStorage 秒开 + 离线可用 + 在线静默镜像。
 * 所有页面禁止直接操作 localStorage，统一经由本文件。
 */

import { mutate, readDb, resetDb, persist, createIotOrder, updateIotOrder } from './localDb';
import { mirror } from './api';
import { logger } from './logger';
import { CAMPUS_NAME, isToday, startOfToday, uid } from '../shared/utils';
import { MAX_DAILY_POINTS, REPORT_COOLDOWN_MIN, DORM_NOTICE_META } from '../shared/constants';
import { CAMPUS_GEO, STAMPS } from '../shared/campusGeoConfig';
import { IOT_DEVICE_CATALOG } from '../shared/seedData';
import type {
  AolanReq,
  AppNotification,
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
  GatePassStatus,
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
  { id: 'stamp_master', title: '三校区行走者', desc: '集齐 4 枚三校区文化印章', points: 10 },
  { id: 'proposal_partner', title: '金点子合伙人', desc: '首次为校园共创提案联名附议', points: 5 },
  { id: 'career_linker', title: '课表规划师', desc: '首次把宣讲会写入自己的课表', points: 5 },
];

export const ACHIEVEMENT_MAP: Record<string, Achievement> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a]),
);

/* ------------------------------ 基础读取 ------------------------------ */

let cooldownBypassUntil = 0;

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

export function setAiKey(key: string) {
  mutate((db) => {
    db.session.aiKey = key;
  });
}

export function getPoints(userId = currentUser().id): number {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId)
    .reduce((sum, p) => sum + p.amount, 0);
}

export function getTodayPoints(userId = currentUser().id): number {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId && isToday(p.createdAt) && p.amount > 0)
    .reduce((sum, p) => sum + p.amount, 0);
}

export function listPointLogs(userId = currentUser().id, limit = 60): PointLog[] {
  return readDb()
    .pointLogs.filter((p) => p.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

function pushNotification(
  db: ReturnType<typeof readDb>,
  userId: string,
  title: string,
  body: string,
  kind: AppNotification['kind'],
  refId?: string,
) {
  db.notifications.unshift({
    id: uid('n'),
    userId,
    title,
    body,
    kind,
    refId,
    read: false,
    createdAt: new Date().toISOString(),
  });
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
): { ok: boolean; message: string; total: number } {
  const userId = opts.userId;
  const today = db.pointLogs
    .filter((p) => p.userId === userId && isToday(p.createdAt) && p.amount > 0)
    .reduce((s, p) => s + p.amount, 0);

  if (opts.enforceCap && opts.amount > 0 && today >= MAX_DAILY_POINTS) {
    return {
      ok: false,
      message: `今日浪花已达 ${MAX_DAILY_POINTS} 分上限，明天再来为校园众包吧～`,
      total: getPoints(userId),
    };
  }

  let amount = opts.amount;
  if (opts.enforceCap && amount > 0) {
    amount = Math.min(amount, MAX_DAILY_POINTS - today);
  }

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

  return {
    ok: true,
    message: amount > 0 ? `浪花积分 +${amount}` : '积分已扣除',
    total: db.pointLogs.filter((p) => p.userId === userId).reduce((s, p) => s + p.amount, 0),
  };
}

function unlock(db: ReturnType<typeof readDb>, achievementId: string): Achievement | undefined {
  if (db.achievements.includes(achievementId)) return undefined;
  const ach = ACHIEVEMENT_MAP[achievementId];
  if (!ach) return undefined;
  db.achievements.push(achievementId);
  return ach;
}

export function listAchievements() {
  const db = readDb();
  return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: db.achievements.includes(a.id) }));
}

/* ------------------------------ 食堂与菜牌 ------------------------------ */

export function listCanteens(campusId: CampusId): Canteen[] {
  return readDb().canteens.filter((c) => c.campusId === campusId);
}

export function getCanteen(id: string): Canteen | undefined {
  return readDb().canteens.find((c) => c.id === id);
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
  mutate((d) => {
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
      ok: earned.ok,
      message: earned.ok ? '感谢上报，已同步给本校区同学' : earned.message,
      points: earned.ok ? 5 : 0,
    };
    if (earned.ok) {
      const ach = unlock(d, 'canteen_saver');
      if (ach) {
        result.achievement = ach;
        pushNotification(d, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
      }
    }
  });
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

export function getDish(id: string): DailyDish | undefined {
  return readDb().dishes.find((d) => d.id === id);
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
  mutate((d) => {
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
      ok: earned.ok,
      message: earned.ok ? `已更新为「${labels[status]}」，浪花 +5` : earned.message,
      points: earned.ok ? 5 : 0,
    };
    if (earned.ok) {
      const ach = unlock(d, 'dish_radar');
      if (ach) {
        result.achievement = ach;
        pushNotification(d, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
      }
    }
  });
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
  const db = readDb();
  const canteen = db.canteens.find((c) => c.id === input.canteenId);
  if (!canteen) return { ok: false, message: '食堂不存在' };
  const existing = db.dishes.find(
    (d) => d.canteenId === input.canteenId && d.name.trim() === input.name.trim(),
  );
  let outcome: ActionResult & { dish?: DailyDish } = { ok: false, message: '上新失败' };
  mutate((d) => {
    const now = new Date().toISOString();
    let dish: DailyDish;
    let points = 10;
    let reason = `拍图上新「${input.name}」`;
    if (existing) {
      dish = d.dishes.find((x) => x.id === existing.id)!;
      dish.image = input.image || dish.image;
      dish.price = input.price;
      dish.status = 'fresh';
      dish.updatedAt = now;
      dish.heat += 6;
      if (!dish.pushedAt) {
        points = 20;
        reason = `首播上新「${input.name}」`;
      }
      dish.pushedAt = now;
      dish.boostUntil = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString();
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
    }
    const earned = award(d, {
      userId: user.id,
      amount: points,
      reason,
      kind: 'publish',
      refId: dish.id,
      campusId: canteen.campusId,
      enforceCap: true,
    });
    outcome = {
      ok: earned.ok,
      message: earned.ok ? `「${dish.name}」已上架，${reason.includes('首播') ? '首播 +20' : '拍图 +10'} 浪花` : earned.message,
      points: earned.ok ? points : 0,
      dish,
    };
    if (earned.ok) {
      const ach = unlock(d, 'dish_scout');
      if (ach) {
        outcome.achievement = ach;
      }
    }
  });
  mirror('dish-publish', input);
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
      unlock(db, 'dish_subscriber');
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
  if (user.role !== 'staff' && user.role !== 'teacher') {
    return { ok: false, message: '请切换到后勤服务端（后勤王师傅）后再推送热菜', count: 0 };
  }
  let count = 0;
  let dishName = '';
  mutate((db) => {
    const dish = db.dishes.find((d) => d.id === dishId);
    if (!dish) return;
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
  return IOT_DEVICE_CATALOG[campusId].map((device) => {
    const record = db.records.find(
      (r) => r.kind === 'device_status' && r.campusId === campusId && r.payload.deviceId === device.id,
    );
    const status = record?.payload.status === 'maintain' ? 'maintain' : 'online';
    return {
      ...device,
      status,
      updatedAt: record ? record.createdAt : '',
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

/** 校园自助设备下单：本地优先落单，在线时静默镜像到 /api/iot/orders */
export function placeIotOrder(input: {
  campusId: CampusId;
  deviceId: string;
  amount: number;
  detail?: string;
  pickupCode?: string;
  status?: IotOrder['status'];
  endsAt?: string;
}): { ok: boolean; message: string; order?: IotOrder } {
  if (isGuest()) return { ok: false, message: '游客身份暂不能下单，请先完成认证' };
  const user = currentUser();
  try {
    const order = createIotOrder({ ...input, userId: user.id });
    mirror('iot-order', { orderId: order.orderId, deviceId: order.deviceId });
    void fetch('/api/iot/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        campusId: input.campusId,
        deviceId: input.deviceId,
        userId: user.id,
        amount: input.amount,
      }),
    }).catch(() => undefined);
    logger.info('iot', `设备下单 ${order.orderId}`, { deviceId: order.deviceId });
    return { ok: true, message: '下单成功，设备已启动', order };
  } catch (err) {
    logger.warn('iot', '设备下单失败', String(err));
    return { ok: false, message: '设备暂时不可用，请稍后再试' };
  }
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

/* ------------------------------ 广场 ------------------------------ */

/** 树洞匿名展示名：马甲只影响展示，积分与归属仍记在 authorId */
export function displayNameOf(post: CommunityPost): string {
  return post.anonymous && post.anonMask ? post.anonMask : post.authorName;
}

export function listPosts(opts: { kind?: PostKind; scope?: 'campus' | 'all'; campusId?: CampusId } = {}): CommunityPost[] {
  const db = readDb();
  return db.posts
    .filter((p) => (opts.kind ? p.kind === opts.kind : true))
    .filter((p) => {
      if (opts.scope !== 'campus') return true;
      return p.campusId === opts.campusId;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  const now = new Date().toISOString();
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
    post.lostfound.claimed = true;
    post.lostfound.claimedBy = user.name;
    post.lostfound.claimedAt = new Date().toISOString();
    award(db, {
      userId: post.authorId,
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
      `「${post.title}」已确认认领，奖励 ${reward} 浪花积分，感谢你让物品回到主人身边。`,
      'system',
      post.id,
    );
    if (post.authorId !== user.id) {
      pushNotification(db, user.id, '核销成功', `「${post.title}」已标记认领，发帖人获得 +${reward} 浪花。`, 'system', post.id);
    }
    result = {
      ok: true,
      message:
        post.authorId === user.id
          ? `核销成功，浪花 +${reward}，信息将永久标记已认领`
          : `已标记认领，发帖人获得 +${reward} 浪花`,
      points: post.authorId === user.id ? reward : 0,
    };
  });
  if (result.ok) {
    mirror('lostfound-claim', { postId });
    logger.info('square', `失物招领核销 ${postId}`);
  }
  return result;
}

export function toggleLike(postId: string): { likes: number; liked: boolean } {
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
  return { likes, liked };
}

export function addComment(postId: string, content: string) {
  const user = currentUser();
  if (!content.trim()) return;
  mutate((db) => {
    const post = db.posts.find((p) => p.id === postId);
    if (!post) return;
    post.comments.push({
      id: uid('cm'),
      author: isGuest() ? '访客' : user.name,
      content: content.trim(),
      createdAt: new Date().toISOString(),
    });
  });
}

/* ------------------------------ 社团 ------------------------------ */

export function listClubs(campusId?: CampusId): Club[] {
  const db = readDb();
  const list = campusId ? db.clubs.filter((c) => c.campusId === campusId) : db.clubs;
  return [...list].sort((a, b) => b.honorStars.length - a.honorStars.length || b.votes - a.votes);
}

export function signupClub(clubId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可报名社团活动' };
  let result: ActionResult = { ok: false, message: '报名失败' };
  mutate((db) => {
    const club = db.clubs.find((c) => c.id === clubId);
    if (!club) return;
    if (club.activity.signups.includes(user.id)) {
      result = { ok: false, message: '你已在报名名单中，活动当天记得签到' };
      return;
    }
    club.activity.signups.push(user.id);
    const earned = award(db, {
      userId: user.id,
      amount: 10,
      reason: `社团活动「${club.name} · ${club.activity.title}」签到`,
      kind: 'activity',
      refId: clubId,
      campusId: club.campusId,
    });
    pushNotification(db, user.id, `已报名「${club.activity.title}」`, `${club.activity.time} · ${club.activity.place}`, 'system', clubId);
    result = { ok: true, message: '签到成功，浪花 +10', points: 10 };
    void earned;
  });
  mirror('club-signup', { clubId });
  return result;
}

export function voteClub(clubId: string): { ok: boolean; message: string; votes: number } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可参与年度投票', votes: 0 };
  let votes = 0;
  let ok = false;
  mutate((db) => {
    const club = db.clubs.find((c) => c.id === clubId);
    if (!club) return;
    if (club.votedBy.includes(user.id)) return;
    club.votedBy.push(user.id);
    club.votes += 1;
    votes = club.votes;
    ok = true;
  });
  if (ok) {
    mirror('club-vote', { clubId });
    logger.info('club', `年度投票 ${clubId}`);
  }
  return {
    ok,
    votes,
    message: ok ? '投票成功，感谢你为社团年度荣誉助力' : '你已经投过票啦，每个社团每人限投 1 票',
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
    if (user.id !== order.publisherId && user.id !== order.takerId) {
      result = { ok: false, message: '只有发布人或接单人可确认完成' };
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
  mutate((db) => {
    const item = db.proposals.find((p) => p.id === id);
    if (!item) return;
    if (item.supporters.includes(user.id)) {
      result = { ok: false, message: '你已经附议过这条提案啦' };
      return;
    }
    item.supporters.push(user.id);
    item.supports += 1;
    const ach = unlock(db, 'proposal_partner');
    const earned = award(db, {
      userId: user.id,
      amount: 5,
      reason: `联名附议「${item.title}」`,
      kind: 'proposal',
      refId: item.id,
      campusId: item.campusId,
    });
    result = { ok: true, message: `附议成功，当前 ${item.supports} 人联名，浪花 +5`, points: 5 };
    if (ach) {
      result.achievement = ach;
      pushNotification(db, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
    void earned;
  });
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
    course.claimed = true;
    course.teacher = user.name;
    if (guide) course.aiGuide = guide;
    result = { ok: true, message: `已认领「${course.name}」，学生将看到「✓ 教师已认领」` };
  });
  mirror('course-claim', { courseId });
  return result;
}

export function addPrivateAdvice(courseId: string, content: string): ActionResult {
  const user = currentUser();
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
    advice.adopted = true;
    result = { ok: true, message: '已标记「已阅采纳」，学生端会看到你的回应' };
  });
  return result;
}

/** 教师工作台汇总：私密建议总量 / 待阅数 / 认领进度 */
export function teacherStats() {
  const courses = readDb().courses;
  const totalAdvice = courses.reduce((s, c) => s + c.feedbacksJson.length, 0);
  const pendingAdvice = courses.reduce((s, c) => s + c.feedbacksJson.filter((a) => !a.adopted).length, 0);
  return {
    totalAdvice,
    pendingAdvice,
    claimed: courses.filter((c) => c.claimed).length,
    unclaimed: courses.filter((c) => !c.claimed),
    courses,
  };
}

/** 学生提交 AI 润色通关攻略：每门课限一次，提交 +15 浪花 */
export function addCourseGuide(courseId: string, content: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可提交通关攻略' };
  const user = currentUser();
  if (user.role !== 'student') return { ok: false, message: '请切换到学生端提交攻略' };
  if (!content.trim()) return { ok: false, message: '攻略内容不能为空' };
  let result: ActionResult = { ok: false, message: '提交失败' };
  mutate((db) => {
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
    });
    result = { ok: true, message: `攻略已发布，${res.message}`, points: 15 };
  });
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
  let created!: CampusRecord;
  mutate((db) => {
    created = {
      id: uid('rec'),
      kind,
      campusId,
      userId: user.id,
      payload,
      createdAt: new Date().toISOString(),
    };
    db.records.unshift(created);
  });
  return created;
}

export function removeRecord(recordId: string) {
  mutate((db) => {
    db.records = db.records.filter((r) => r.id !== recordId);
  });
}

/** 拼车大厅占坑：扣减余座、记录乘客并推送确认通知 */
export function joinCarpool(recordId: string): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可占坑拼车' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '拼车信息不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'carpool');
    if (!rec) return;
    const seats = Number(rec.payload.seats ?? 0);
    const occupants = Array.isArray(rec.payload.occupants) ? (rec.payload.occupants as string[]) : [];
    if (occupants.includes(user.id)) {
      result = { ok: false, message: '你已经占坑这条拼车了' };
      return;
    }
    if (seats <= 0) {
      result = { ok: false, message: '该拼车已满座，换一条同行信息试试' };
      return;
    }
    rec.payload = { ...rec.payload, seats: seats - 1, occupants: [...occupants, user.id] };
    pushNotification(
      db,
      user.id,
      '拼车占坑成功',
      `${String(rec.payload.route ?? '拼车')} · 余 ${seats - 1} 座，请尽快联系车主确认。`,
      'system',
      recordId,
    );
    result = { ok: true, message: `占坑成功，余 ${seats - 1} 座，请联系车主确认` };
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

/** 校准余座：每个自习点每天一次，奖励 +5 浪花 */
export function calibrateStudySeats(input: { campusId: CampusId; spotId: string; spotName: string }): ActionResult {
  if (isGuest()) return { ok: false, message: '登录后可校准余座' };
  const user = currentUser();
  let result: ActionResult = { ok: false, message: '今日已校准过这个自习点' };
  mutate((db) => {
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
    });
    if (!res.ok) {
      result = { ok: false, message: res.message };
      return;
    }
    db.records.unshift({
      id: uid('rec'),
      kind: 'study_checkin',
      campusId: input.campusId,
      userId: user.id,
      payload: { spotId: input.spotId, spotName: input.spotName, type: 'calibrate', at: new Date().toISOString() },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '余座校准成功', `「${input.spotName}」余座数据已更新，浪花 +5。`, 'system', refId);
    result = { ok: true, message: '校准成功，余座已更新，浪花 +5' };
  });
  if (result.ok) {
    mirror('study-calibrate', { spotId: input.spotId });
    logger.info('study', `校准余座 ${input.spotName}`);
  }
  return result;
}

export function listTimetable(): (TimetableSlot & { recordId: string })[] {
  return getRecordPayloads<TimetableSlot>('timetable').sort((a, b) =>
    a.weekday === b.weekday ? a.startSlot - b.startSlot : a.weekday - b.weekday,
  );
}

export function listGrades(): GradeItem[] {
  return getRecordPayloads<GradeItem>('grade');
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
  const weighted = credits
    ? grades.reduce((s, g) => s + gradePoint(g.score) * g.credit, 0) / credits
    : 0;
  return { gpa: Math.round(weighted * 100) / 100, credits, weighted };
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
    pushNotification(db, user.id, '投递已记录', `${career.company} · ${career.title}，进度可在投递看板查看。`, 'academic', career.id);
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
  mutate((db) => {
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
    });
    points = res.message.includes('+') ? 5 : 0;
  });
  return { ok: true, message: '考研打卡成功，浪花 +5，稳住节奏', points };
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

export function joinCareerTalk(career: CareerItem): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可加入课表' };
  if (isCareerJoined(career.id)) return { ok: false, message: '该宣讲会已在你的课表中' };
  const weekday = Object.keys(WEEKDAY_MAP).find((k) => career.time.includes(k)) ?? '周三';
  const wd = WEEKDAY_MAP[weekday];
  const slotStart = career.time.includes('19:') ? 9 : career.time.includes('14:') || career.time.includes('15:') ? 7 : 3;
  mutate((db) => {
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
        startSlot: slotStart,
        endSlot: slotStart + 1,
        weeks: '本周',
        location: career.place,
        slotType: 'career_talk',
        careerId: career.id,
      },
      createdAt: new Date().toISOString(),
    });
    pushNotification(db, user.id, '宣讲会已加入课表', `${career.title} · ${career.time} · ${career.place}`, 'academic', career.id);
    const ach = unlock(db, 'career_linker');
    if (ach) {
      pushNotification(db, user.id, `解锁成就「${ach.title}」`, ach.desc, 'system');
    }
  });
  mirror('career-join', { careerId: career.id });
  return { ok: true, message: `已写入课表：${weekday}第 ${slotStart}-${slotStart + 1} 节` };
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

export function listGatePasses(campusId?: CampusId): (GatePass & { recordId: string })[] {
  return getRecordPayloads<GatePass>('gate_pass')
    .filter((p) => (campusId ? p.campusId === campusId : true))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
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
  if (input.visitType !== '亲友步行入校' && !input.plate?.trim()) {
    return { ok: false, message: '车辆入校请填写车牌号' };
  }
  const user = currentUser();
  const pass: GatePass = {
    id: uid('gp'),
    campusId: input.campusId,
    visitType: input.visitType,
    name: input.name.trim(),
    plate: input.plate?.trim() || undefined,
    reason: input.reason,
    date: input.date,
    slot: input.slot,
    status: '待审批',
    applicantId: user.id,
    applicantName: user.name,
    createdAt: new Date().toISOString(),
  };
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'gate_pass',
      campusId: input.campusId,
      userId: user.id,
      payload: pass as unknown as Record<string, unknown>,
      createdAt: pass.createdAt,
    });
  });
  mirror('gate-pass', { passId: pass.id });
  logger.info('gate', `入校报备提交 ${pass.id}`);
  return { ok: true, message: '报备已提交，保卫处审批后会推送通行凭证' };
}

/** 后勤一键批准：写入凭证码并给学生推送红点通知 */
export function approveGatePass(recordId: string): ActionResult {
  const user = currentUser();
  if (user.role !== 'staff') return { ok: false, message: '仅后勤服务端可审批入校报备' };
  let result: ActionResult = { ok: false, message: '报备单不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'gate_pass');
    if (!rec) return;
    const pass = rec.payload as unknown as GatePass;
    if (pass.status === '已批准') {
      result = { ok: false, message: '该报备已批准，凭证已发送给申请人' };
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
  if (result.ok) {
    mirror('gate-pass-approve', { recordId });
    logger.info('gate', `入校报备审批通过 ${recordId}`);
  }
  return result;
}

export function rejectGatePass(recordId: string, reason = '时段冲突，请调整来访时间'): ActionResult {
  if (currentUser().role !== 'staff') return { ok: false, message: '仅后勤服务端可审批入校报备' };
  let result: ActionResult = { ok: false, message: '报备单不存在' };
  mutate((db) => {
    const rec = db.records.find((r) => r.id === recordId && r.kind === 'gate_pass');
    if (!rec) return;
    const pass = rec.payload as unknown as GatePass;
    pass.status = '已驳回';
    pass.note = reason;
    rec.payload = pass as unknown as Record<string, unknown>;
    pushNotification(db, pass.applicantId, '入校报备未通过', `${pass.name}：${reason}`, 'system', pass.id);
    result = { ok: true, message: '已驳回并通知申请人' };
  });
  return result;
}

/** 待审批入校报备数量（后勤工作台角标） */
export function pendingGatePassCount(campusId: CampusId): number {
  return listGatePasses(campusId).filter((p) => p.status === '待审批').length;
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
}

export function listClassGroups(campusId?: CampusId): (ClassGroupCheckin & { recordId: string })[] {
  return getRecordPayloads<ClassGroupCheckin>('class_group')
    .filter((g) => (campusId ? g.campusId === campusId : true))
    .sort((a, b) => b.confirmed - a.confirmed);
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
  return getRecordPayloads<MockInterviewRecord>('mock_interview').sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function listAolan(): AolanReq[] {
  return getRecordPayloads<AolanReq>('aolan_req');
}

export function createAolanReq(type: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可在线办理' };
  mutate((db) => {
    db.records.unshift({
      id: uid('rec'),
      kind: 'aolan_req',
      campusId: user.homeCampusId,
      userId: user.id,
      payload: {
        id: uid('al'),
        type,
        title: `${type}（在线办理）`,
        status: '已受理',
        time: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
        note: '已同步至奥蓝门户，可在「我的申请」查看进度',
      },
      createdAt: new Date().toISOString(),
    });
  });
  return { ok: true, message: `${type}申请已提交，请留意奥蓝门户通知` };
}

/* ------------------------------ 福利商城 ------------------------------ */

export function listWelfare(): WelfareItem[] {
  return readDb().welfare;
}

export function getWeeklyPoints(): number {
  const since = startOfToday() - 6 * 24 * 60 * 60 * 1000;
  return readDb()
    .pointLogs.filter((p) => new Date(p.createdAt).getTime() >= since && p.amount > 0)
    .reduce((s, p) => s + p.amount, 0);
}

export function redeemWelfare(itemId: string): ActionResult {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可兑换福利' };
  const db = readDb();
  const item = db.welfare.find((w) => w.id === itemId);
  if (!item) return { ok: false, message: '福利不存在' };
  if (item.stock <= 0) return { ok: false, message: '该福利已兑完，看看其他专区吧' };
  if (getPoints(user.id) < item.points) {
    return { ok: false, message: `浪花积分不足，还差 ${item.points - getPoints(user.id)} 分` };
  }
  mutate((d) => {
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
      if (!d.skus.includes(item.skinId)) d.skus.push(item.skinId);
    }
    pushNotification(d, user.id, '兑换成功', `「${item.title}」已发放，核销码见福利券包。`, 'welfare', itemId);
  });
  mirror('welfare-redeem', { itemId });
  logger.info('welfare', `兑换福利 ${item.title}`);
  return { ok: true, message: `兑换成功，已扣除 ${item.points} 浪花积分` };
}

export function listRedemptions() {
  return readDb().records.filter((r) => r.kind === 'welfare_redeem');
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
  return readDb().skus;
}

export function getDorm(): DormInfo {
  return readDb().dorm;
}

export function payDormBill(billId: string): ActionResult {
  const db = readDb();
  const bill = db.dorm.bills.find((b) => b.id === billId);
  if (!bill) return { ok: false, message: '账单不存在' };
  if (bill.paid) return { ok: false, message: '该账单已缴费' };
  if (db.dorm.balance < bill.total) return { ok: false, message: `余额不足，还差 ¥${(bill.total - db.dorm.balance).toFixed(1)}` };
  mutate((d) => {
    const target = d.dorm.bills.find((b) => b.id === billId);
    if (!target) return;
    target.paid = true;
    d.dorm.balance = Math.round((d.dorm.balance - target.total) * 10) / 10;
    d.records.unshift({
      id: uid('rec'),
      kind: 'shop_order',
      campusId: d.dorm.campusId,
      userId: currentUser().id,
      payload: { title: `宿舍水电缴费 ${target.month}`, price: target.total, status: '已缴费' },
      createdAt: new Date().toISOString(),
    });
    pushNotification(d, currentUser().id, '水电缴费成功', `${target.month} 账单 ¥${target.total} 已缴清。`, 'system');
  });
  return { ok: true, message: '缴费成功' };
}

export function rechargeDorm(amount: number): ActionResult {
  mutate((d) => {
    d.dorm.balance = Math.round((d.dorm.balance + amount) * 10) / 10;
    d.records.unshift({
      id: uid('rec'),
      kind: 'shop_order',
      campusId: d.dorm.campusId,
      userId: currentUser().id,
      payload: { title: '宿舍水电充值', price: amount, status: '已到账' },
      createdAt: new Date().toISOString(),
    });
  });
  return { ok: true, message: `充值成功，当前余额与用量已更新` };
}

/* ------------------------------ 地图印章与海宝 ------------------------------ */

export function listStamps() {
  const db = readDb();
  return STAMPS.map((s) => ({ ...s, lit: db.stamps.includes(s.id) }));
}

export function lightStamp(stampId: string): { ok: boolean; message: string; achievement?: Achievement } {
  const user = currentUser();
  if (isGuest()) return { ok: false, message: '登录后可点亮文化印章' };
  const db = readDb();
  if (db.stamps.includes(stampId)) return { ok: false, message: '这枚印章已经点亮啦' };
  const stamp = STAMPS.find((s) => s.id === stampId);
  if (!stamp) return { ok: false, message: '印章不存在' };
  let achievement: Achievement | undefined;
  mutate((d) => {
    d.stamps.push(stampId);
    award(d, {
      userId: user.id,
      amount: 10,
      reason: `点亮文化印章 · ${stamp.name}`,
      kind: 'stamp',
      campusId: stamp.campusId,
      refId: stampId,
    });
    pushNotification(d, user.id, `点亮「${stamp.name}」`, stamp.desc, 'system', stampId);
    if (d.stamps.length >= STAMPS.length) {
      const ach = unlock(d, 'stamp_master');
      if (ach) achievement = ach;
    }
  });
  mirror('stamp-light', { stampId });
  return {
    ok: true,
    message: `印章点亮成功，浪花 +10 ·「${stamp.motto}」`,
    achievement,
  };
}

export function setHaiBaoSkin(skin: number) {
  mutate((db) => {
    db.users.forEach((u) => {
      if (u.id === db.session.userId) u.avatarSkin = skin;
    });
  });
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
        subtitle: '真实经纬度 · 三校区地标',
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
    if (match(m.title)) {
      hits.push({
        id: m.id,
        title: m.title,
        subtitle: `${CAMPUS_GEO[m.campusId].name} · ¥${m.price}`,
        group: m.kind === 'shop' ? '校内商店' : '二手集市',
        route: '/market',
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
        subtitle: `${CAMPUS_GEO[p.campusId].name} · ${p.authorName}`,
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
        route: '/welfare',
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
