/** 本地乐观数据库：localStorage 持久化 + schema 版本校验 + 配额兜底 */

import type { LocalDb } from './seed';
import { createSeed } from './seed';
import { logger } from './logger';
import { compressImage } from '../shared/utils';
import { IOT_DEVICE_CATALOG } from '../shared/seedData';
import type { CampusId, IotOrder } from '../shared/types';

const KEY = 'szz.db';
export const DB_SCHEMA_VERSION = 10;

let cache: LocalDb | null = null;

function normalize(raw: Partial<LocalDb>): LocalDb {
  const seed = createSeed();
  return {
    schema: DB_SCHEMA_VERSION,
    users: raw.users?.length ? raw.users : seed.users,
    canteens: raw.canteens?.length ? raw.canteens : seed.canteens,
    dishes: raw.dishes ?? seed.dishes,
    pointLogs: raw.pointLogs ?? seed.pointLogs,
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
    dorm: raw.dorm ?? seed.dorm,
    stamps: raw.stamps ?? [],
    achievements: raw.achievements ?? [],
    skus: raw.skus ?? [],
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

export function persist(db: LocalDb) {
  cache = db;
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch (err) {
    logger.warn('db', '本地存储写入失败，执行瘦身重试', { err: String(err) });
    try {
      const slim: LocalDb = {
        ...db,
        marketItems: db.marketItems.map((m) => ({
          ...m,
          image: m.image.startsWith('data:') ? '' : m.image,
        })),
        posts: db.posts.map((p) => ({
          ...p,
          images: p.images.filter((i) => !i.startsWith('data:')),
        })),
        pointLogs: db.pointLogs.slice(-80),
      };
      localStorage.setItem(KEY, JSON.stringify(slim));
      cache = slim;
      logger.info('db', '瘦身写入成功');
    } catch (e2) {
      logger.error('db', '本地存储仍不可用，仅保留内存态', { err: String(e2) });
    }
  }
}

export function mutate(mutator: (db: LocalDb) => void): LocalDb {
  const db = readDb();
  mutator(db);
  persist(db);
  return db;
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

export function dbSizeKb(): number {
  try {
    return Math.round(((localStorage.getItem(KEY)?.length ?? 0) / 1024) * 10) / 10;
  } catch {
    return 0;
  }
}

/* ------------------------------ 演示数据与图片 ------------------------------ */

/** 恢复三校区演示种子（供「我的 · 恢复默认数据」与评委演示使用） */
export function resetDemoData(): LocalDb {
  return resetDb();
}

/** AI 识图双档压缩：最长边 ≤ 800px */
export function compressForAi(file: File): Promise<string> {
  return compressImage(file, 800, 0.8);
}

/** 本地存储双档压缩：最长边 ≤ 360px，防止 localStorage 爆仓 */
export function compressForStore(file: File): Promise<string> {
  return compressImage(file, 360, 0.7);
}

/* ------------------------------ IoT 离线引擎 ------------------------------ */

export function listIotDevices(campusId: CampusId, offlineDb?: LocalDb) {
  const db = offlineDb ?? readDb();
  return IOT_DEVICE_CATALOG[campusId].map((device) => {
    const record = db.records.find(
      (r) => r.kind === 'device_status' && r.campusId === campusId && r.payload.deviceId === device.id,
    );
    return {
      ...device,
      status: record?.payload.status === 'maintain' ? ('maintain' as const) : ('online' as const),
      updatedAt: record?.createdAt ?? '',
    };
  });
}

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

export function getIotOrder(orderId: string): IotOrder | null {
  const record = readDb().records.find((r) => r.kind === 'iot_order' && r.id === orderId);
  return record ? (record.payload as unknown as IotOrder) : null;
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
