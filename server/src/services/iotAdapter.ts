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

let cached: IotVendorAdapter | null = null;

export function getIotAdapter(): IotVendorAdapter {
  if (cached) return cached;
  cached = process.env.IOT_MODE === 'vendor_http' ? new HttpVendorAdapter(endpointsFromEnv()) : new MockIotAdapter();
  return cached;
}

export function resetIotAdapter() {
  cached = null;
}
