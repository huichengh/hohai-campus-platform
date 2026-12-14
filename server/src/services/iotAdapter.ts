/**
 * 第三方 IoT / 硬件预留适配层。
 * IOT_MODE=mock 使用内置模拟网关；IOT_MODE=vendor_http 对接真实厂商 HTTP 网关。
 * 真实网关未配置时自动回退 mock，保证演示不中断。
 */

import type { CampusId, IotDevice, IotDeviceType, IotOrder, IotOrderStatus } from '../shared/types';
import { IOT_DEVICE_SEED } from '../shared/seedData';

export interface CreateIotOrderInput {
  campusId: CampusId;
  deviceId: string;
  userId: string;
  amount?: number;
}

export interface IotVendorAdapter {
  readonly vendor: string;
  listDevices(): Promise<IotDevice[]>;
  createOrder(input: CreateIotOrderInput): Promise<IotOrder>;
  getOrder(orderId: string): Promise<IotOrder | null>;
  handleWebhook(payload: unknown): Promise<{ orderId: string; status: IotOrderStatus } | null>;
}

const nowIso = () => new Date().toISOString();
const orderId = () => `iot_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function deviceTypeOf(deviceId: string): IotDeviceType {
  if (deviceId.includes('washer')) return 'washer';
  if (deviceId.includes('coffee')) return 'coffee';
  return 'printer';
}

export class MockIotAdapter implements IotVendorAdapter {
  readonly vendor = 'mock';
  private orders = new Map<string, IotOrder>();

  async listDevices(): Promise<IotDevice[]> {
    return IOT_DEVICE_SEED.map((d) => ({ ...d, updatedAt: nowIso() }));
  }

  async createOrder(input: CreateIotOrderInput): Promise<IotOrder> {
    const now = nowIso();
    const order: IotOrder = {
      orderId: orderId(),
      campusId: input.campusId,
      deviceId: input.deviceId,
      deviceType: deviceTypeOf(input.deviceId),
      userId: input.userId,
      vendor: 'mock',
      status: 'accepted',
      amount: input.amount ?? 0,
      createdAt: now,
      updatedAt: now,
    };
    this.orders.set(order.orderId, order);
    return order;
  }

  async getOrder(id: string): Promise<IotOrder | null> {
    return this.orders.get(id) ?? null;
  }

  async handleWebhook(payload: unknown): Promise<{ orderId: string; status: IotOrderStatus } | null> {
    const body = payload as { orderId?: string; status?: IotOrderStatus } | null;
    if (!body?.orderId) return null;
    const order = this.orders.get(body.orderId);
    const status = body.status ?? 'done';
    if (order) {
      order.status = status;
      order.updatedAt = nowIso();
    }
    return { orderId: body.orderId, status };
  }
}

interface VendorEndpoint {
  base: string;
  token: string;
}

export class HttpVendorAdapter implements IotVendorAdapter {
  readonly vendor = 'vendor_http';
  private endpoints: Record<IotDeviceType, VendorEndpoint>;

  constructor(endpoints: Record<IotDeviceType, VendorEndpoint>) {
    this.endpoints = endpoints;
  }

  private endpointOf(deviceId: string): VendorEndpoint {
    return this.endpoints[deviceTypeOf(deviceId)];
  }

  private async call<T>(url: string, token: string, init?: RequestInit): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(`vendor gateway ${res.status}`);
    return (await res.json()) as T;
  }

  async listDevices(): Promise<IotDevice[]> {
    const entries = Object.values(this.endpoints).filter((e) => e.base);
    const lists = await Promise.all(
      entries.map((e) =>
        this.call<{ devices?: IotDevice[] }>(`${e.base}/devices`, e.token)
          .then((r) => r.devices ?? [])
          .catch(() => []),
      ),
    );
    const merged = lists.flat();
    return merged.length ? merged : new MockIotAdapter().listDevices();
  }

  async createOrder(input: CreateIotOrderInput): Promise<IotOrder> {
    const endpoint = this.endpointOf(input.deviceId);
    if (!endpoint?.base) return new MockIotAdapter().createOrder(input);
    try {
      return await this.call<IotOrder>(`${endpoint.base}/orders`, endpoint.token, {
        method: 'POST',
        body: JSON.stringify(input),
      });
    } catch {
      return new MockIotAdapter().createOrder(input);
    }
  }

  async getOrder(id: string): Promise<IotOrder | null> {
    for (const endpoint of Object.values(this.endpoints)) {
      if (!endpoint.base) continue;
      try {
        return await this.call<IotOrder>(`${endpoint.base}/orders/${id}`, endpoint.token);
      } catch {
        /* 尝试下一个厂商 */
      }
    }
    return null;
  }

  async handleWebhook(payload: unknown): Promise<{ orderId: string; status: IotOrderStatus } | null> {
    const body = payload as { orderId?: string; status?: IotOrderStatus } | null;
    if (!body?.orderId) return null;
    return { orderId: body.orderId, status: body.status ?? 'done' };
  }
}

function endpointsFromEnv(): Record<IotDeviceType, VendorEndpoint> {
  return {
    washer: { base: process.env.WASHER_API_BASE ?? '', token: process.env.WASHER_API_TOKEN ?? '' },
    printer: { base: process.env.PRINTER_API_BASE ?? '', token: process.env.PRINTER_API_TOKEN ?? '' },
    coffee: { base: process.env.COFFEE_API_BASE ?? '', token: process.env.COFFEE_API_TOKEN ?? '' },
  };
}

/* ------------------------------ 保卫处道闸 / 门禁预留接口 ------------------------------ */

export interface GateAccessRequest {
  passCode: string;
  campusId: CampusId;
  name: string;
  plate?: string;
  direction: 'in' | 'out';
}

export interface GateAccessResult {
  accepted: boolean;
  gate?: string;
  message: string;
  vendor: string;
}

/** 道闸厂商标准适配接口：真实厂商按此实现即可无缝替换 */
export interface GateAccessVendorAdapter {
  readonly vendor: string;
  /** 校验临时通行凭证并抬杆放行 */
  openBarrier(input: GateAccessRequest): Promise<GateAccessResult>;
  /** 查询道闸在线状态 */
  listGates(campusId: CampusId): Promise<{ gateId: string; name: string; online: boolean }[]>;
}

export class MockGateAccessAdapter implements GateAccessVendorAdapter {
  readonly vendor = 'mock';

  async openBarrier(input: GateAccessRequest): Promise<GateAccessResult> {
    return {
      accepted: Boolean(input.passCode),
      gate: `${input.campusId}-gate-1`,
      message: input.passCode ? '凭证有效，模拟抬杆放行' : '凭证为空，拒绝放行',
      vendor: this.vendor,
    };
  }

  async listGates(campusId: CampusId) {
    return [
      { gateId: `${campusId}-gate-1`, name: '南门', online: true },
      { gateId: `${campusId}-gate-2`, name: '西门', online: true },
    ];
  }
}

export class HttpGateAccessAdapter implements GateAccessVendorAdapter {
  readonly vendor = 'vendor_http';

  constructor(private base: string, private token: string) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.base}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
    if (!res.ok) throw new Error(`gate gateway ${res.status}`);
    return (await res.json()) as T;
  }

  async openBarrier(input: GateAccessRequest): Promise<GateAccessResult> {
    try {
      const data = await this.call<{ accepted?: boolean; gate?: string; message?: string }>('/gate/open', {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return {
        accepted: Boolean(data.accepted),
        gate: data.gate,
        message: data.message ?? '道闸网关已响应',
        vendor: this.vendor,
      };
    } catch {
      return new MockGateAccessAdapter().openBarrier(input);
    }
  }

  async listGates(campusId: CampusId) {
    try {
      const data = await this.call<{ gates?: { gateId: string; name: string; online: boolean }[] }>(
        `/gate/list?campusId=${encodeURIComponent(campusId)}`,
      );
      return data.gates ?? [];
    } catch {
      return new MockGateAccessAdapter().listGates(campusId);
    }
  }
}

let cachedGate: GateAccessVendorAdapter | null = null;

/** GATE_API_BASE_URL / GATE_API_KEY 配置后自动启用真实道闸网关，否则回退 mock */
export function getGateAccessAdapter(): GateAccessVendorAdapter {
  if (cachedGate) return cachedGate;
  const base = process.env.GATE_API_BASE_URL ?? '';
  const key = process.env.GATE_API_KEY ?? '';
  cachedGate = base ? new HttpGateAccessAdapter(base, key) : new MockGateAccessAdapter();
  return cachedGate;
}

export function resetGateAccessAdapter() {
  cachedGate = null;
}

let cached: IotVendorAdapter | null = null;

export function getIotAdapter(): IotVendorAdapter {
  if (cached) return cached;
  cached = process.env.IOT_MODE === 'vendor_http' ? new HttpVendorAdapter(endpointsFromEnv()) : new MockIotAdapter();
  return cached;
}

export function resetIotAdapter() {
  cached = null;
}
