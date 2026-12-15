/** 本地乐观数据库：localStorage 持久化 + schema 版本校验 + 配额兜底 */

import type { LocalDb, UserAssets } from '../shared/seedData';
import { createSeed } from '../shared/seedData';
import { logger } from './logger';
import { IOT_DEVICE_CATALOG } from '../shared/seedData';
import type { CampusId, IotOrder, PointLog } from '../shared/types';

const KEY = 'szz.db';
export const DB_SCHEMA_VERSION = 10;

let cache: LocalDb | null = null;

/** 本地存储配额溢出：事务已回滚，业务层可捕获后给出温和提示 */
export class QuotaError extends Error {
  constructor(message = '浏览器存储空间已满，可到「我的」清理或恢复初始数据后重试') {
    super(message);
    this.name = 'QuotaError';
  }
}

export function isQuotaError(err: unknown): err is QuotaError {
  return err instanceof QuotaError;
}

/** 资产映射兜底：确保每个账号都有印章 / 成就 / 皮肤，且至少拥有默认皮肤 0 */
function normalizeAssets(assets?: Partial<UserAssets>): UserAssets {
  const skins = Array.isArray(assets?.skins) && assets.skins.length ? [...assets.skins] : [0];
  if (!skins.includes(0)) skins.unshift(0);
  return {
    stamps: Array.isArray(assets?.stamps) ? [...assets.stamps] : [],
    achievements: Array.isArray(assets?.achievements) ? [...assets.achievements] : [],
    skins,
  };
}

/** 积分流水瘦身：保留最新 200 条，旧流水按用户折叠结转，积分与成长值前后恒等 */
function foldPointLogs(logs: PointLog[]): PointLog[] {
  if (logs.length <= 240) return logs;
  const kept = logs.slice(0, 200);
  const older = logs.slice(200);
  const byUser = new Map<string, { all: number; positive: number }>();
  older.forEach((p) => {
    const stat = byUser.get(p.userId) ?? { all: 0, positive: 0 };
    stat.all += p.amount;
    if (p.amount > 0) stat.positive += p.amount;
    byUser.set(p.userId, stat);
  });
  /* 结转流水沿用被折叠段最旧时间，避免污染「今日已获得」与每日上限 */
  const createdAt = older[older.length - 1]?.createdAt ?? new Date(0).toISOString();
  const carry: PointLog[] = [];
  byUser.forEach((stat, userId) => {
    /* 正向成长单独结转，保证 getGrowthPoints 折叠前后恒等 */
    if (stat.positive > 0) {
      carry.push({
        id: `p_carry_pos_${userId}`,
        userId,
        amount: stat.positive,
        reason: '历史成长结转',
        kind: 'system',
        createdAt,
      });
    }
    /* 消费净额单独负向结转，保证 getPoints 折叠前后恒等，绝不把消费退回可用积分 */
    const spent = stat.all - stat.positive;
    if (spent < 0) {
      carry.push({
        id: `p_carry_neg_${userId}`,
        userId,
        amount: spent,
        reason: '历史消费结转',
        kind: 'system',
        createdAt,
      });
    }
  });
  return [...kept, ...carry];
}

function normalize(raw: Partial<LocalDb>): LocalDb {
  const seed = createSeed();
  const users = raw.users?.length ? raw.users : seed.users;
  /* 旧缓存迁移：补齐种子账号的班级职务，避免老数据丢失班委权限 */
  users.forEach((u) => {
    const seeded = seed.users.find((s) => s.id === u.id);
    if (seeded?.classDuty && !u.classDuty) u.classDuty = seeded.classDuty;
  });
  /* 旧缓存迁移：顶层 stamps / achievements / skus 归入 user_student_1 */
  const legacyAssets: Partial<UserAssets> = {
    stamps: raw.stamps ?? [],
    achievements: raw.achievements ?? [],
    skins: raw.skus ?? [],
  };
  const userAssets: Record<string, UserAssets> = {};
  users.forEach((u) => {
    userAssets[u.id] = normalizeAssets(raw.userAssets?.[u.id]);
  });
  if (!raw.userAssets?.user_student_1) userAssets.user_student_1 = normalizeAssets(legacyAssets);

  /* 旧缓存水费迁移：账单统一重算为纯电费（0.55 元 / kWh） */
  const dorm = raw.dorm
    ? {
        campusId: raw.dorm.campusId,
        building: raw.dorm.building,
        room: raw.dorm.room,
        electricity: raw.dorm.electricity,
        balance: raw.dorm.balance,
        bills: (raw.dorm.bills ?? seed.dorm.bills).map((b) => ({
          id: b.id,
          month: b.month,
          electricity: b.electricity,
          total: typeof b.water === 'number' ? Math.round(b.electricity * 0.55 * 10) / 10 : b.total,
          paid: b.paid,
        })),
      }
    : seed.dorm;

  return {
    schema: DB_SCHEMA_VERSION,
    users,
    canteens: raw.canteens?.length ? raw.canteens : seed.canteens,
    dishes: raw.dishes ?? seed.dishes,
    pointLogs: foldPointLogs(raw.pointLogs ?? seed.pointLogs),
    notifications: raw.notifications ?? seed.notifications,
    posts: raw.posts ?? seed.posts,
    clubs: raw.clubs ?? seed.clubs,
    marketItems: raw.marketItems ?? seed.marketItems,
    errands: raw.errands ?? seed.errands,
    proposals: raw.proposals ?? seed.proposals,
    courses: raw.courses ?? seed.courses,
    records: raw.records ?? seed.records,
    welfare: raw.welfare ?? seed.welfare,
    alumniReferrals: raw.alumniReferrals ?? seed.alumniReferrals,
    dorm,
    stamps: raw.stamps ?? [],
    achievements: raw.achievements ?? [],
    skus: raw.skus ?? [],
    userAssets,
    session: raw.session ?? seed.session,
  };
}

export function readDb(): LocalDb {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      cache = createSeed();
      persist(cache);
      logger.info('db', '首次启动，写入演示种子数据', { schema: DB_SCHEMA_VERSION });
      return cache;
    }
    const parsed = JSON.parse(raw) as Partial<LocalDb> & { schema?: number };
    if (parsed.schema !== DB_SCHEMA_VERSION) {
      logger.warn('db', 'schema 版本不匹配，重建演示数据', { from: parsed.schema, to: DB_SCHEMA_VERSION });
      cache = createSeed();
      persist(cache);
      return cache;
    }
    cache = normalize(parsed);
    return cache;
  } catch (err) {
    logger.error('db', '本地数据读取失败，回退种子数据', { err: String(err) });
    cache = createSeed();
    return cache;
  }
}

/** 瘦身副本：剔除大图并按 200 条折叠积分流水 */
function slimDb(db: LocalDb): LocalDb {
  return {
    ...db,
    marketItems: db.marketItems.map((m) => ({
      ...m,
      image: m.image.startsWith('data:') ? '' : m.image,
    })),
    posts: db.posts.map((p) => ({
      ...p,
      images: p.images.filter((i) => !i.startsWith('data:')),
    })),
    dishes: db.dishes.map((d) => ({
      ...d,
      image: d.image.startsWith('data:') && d.image.length > 12000 ? '' : d.image,
    })),
    proposals: db.proposals.map((p) => ({
      ...p,
      images: p.images.filter((i) => !(i.startsWith('data:') && i.length > 12000)),
    })),
    pointLogs: foldPointLogs(db.pointLogs),
  };
}

/** 写入本地存储，返回是否成功落盘；失败时自动瘦身重试 */
export function persist(db: LocalDb): boolean {
  cache = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
    return true;
  } catch (err) {
    logger.warn('db', '本地存储写入失败，执行瘦身重试', { err: String(err) });
    try {
      const slim = slimDb(db);
      localStorage.setItem(KEY, JSON.stringify(slim));
      cache = slim;
      logger.info('db', '瘦身写入成功');
      return true;
    } catch (e2) {
      logger.error('db', '本地存储仍不可用，事务将回滚', { err: String(e2) });
      return false;
    }
  }
}

export function mutate(mutator: (db: LocalDb) => void): LocalDb {
  const db = readDb();
  const snapshot = JSON.stringify(db);
  mutator(db);
  if (persist(db)) return cache ?? db;
  /* 写盘失败：回滚内存快照并抛出配额异常，杜绝半成功状态 */
  try {
    cache = JSON.parse(snapshot) as LocalDb;
  } catch {
    cache = normalize(JSON.parse(snapshot) as Partial<LocalDb>);
  }
  logger.error('db', '本地存储写入失败，已回滚本次事务');
  throw new QuotaError();
}

export function resetDb(): LocalDb {
  const fresh = createSeed();
  cache = fresh;
  try {
    localStorage.setItem(KEY, JSON.stringify(fresh));
  } catch (err) {
    logger.error('db', '重置演示数据写入失败', { err: String(err) });
  }
  logger.info('db', '演示数据已恢复初始状态');
  return fresh;
}

/* ------------------------------ IoT 离线引擎 ------------------------------ */

/** 离线创建 IoT 订单，写入 CampusRecord(kind='iot_order') */
export function createIotOrder(input: {
  campusId: CampusId;
  deviceId: string;
  userId: string;
  vendor?: string;
  amount?: number;
  status?: IotOrder['status'];
  detail?: string;
  pickupCode?: string;
  endsAt?: string;
}): IotOrder {
  const device = IOT_DEVICE_CATALOG[input.campusId].find((d) => d.id === input.deviceId);
  if (!device) throw new Error('设备不存在');
  const now = new Date().toISOString();
  const order: IotOrder = {
    orderId: `iot_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    campusId: input.campusId,
    deviceId: input.deviceId,
    deviceType: device.type,
    userId: input.userId,
    vendor: input.vendor ?? 'mock',
    status: input.status ?? 'pending',
    amount: input.amount ?? 0,
    detail: input.detail,
    pickupCode: input.pickupCode,
    endsAt: input.endsAt,
    createdAt: now,
    updatedAt: now,
  };
  mutate((db) => {
    db.records.unshift({
      id: order.orderId,
      kind: 'iot_order',
      campusId: input.campusId,
      userId: input.userId,
      payload: order as unknown as Record<string, unknown>,
      createdAt: now,
    });
  });
  logger.info('iot', `离线创建订单 ${order.orderId}`, { deviceId: input.deviceId });
  return order;
}

export function updateIotOrder(orderId: string, status: IotOrder['status']): IotOrder | null {
  let result: IotOrder | null = null;
  mutate((db) => {
    const record = db.records.find((r) => r.kind === 'iot_order' && r.id === orderId);
    if (!record) return;
    const order = record.payload as unknown as IotOrder;
    order.status = status;
    order.updatedAt = new Date().toISOString();
    record.payload = order as unknown as Record<string, unknown>;
    result = order;
  });
  return result;
}
