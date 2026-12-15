/** IoT / 硬件预留路由：设备列表、下单、查单、厂商回调 */

import { Router } from 'express';
import type { PrismaClient } from '@prisma/client';
import { getIotAdapter } from '../services/iotAdapter';
import { log } from '../lib/logger';
import type { CampusId, IotOrder, IotOrderStatus } from '../shared/types';

const ORDER_KIND = 'iot_order';

function parseOrder(payload: string): IotOrder | null {
  try {
    const parsed = JSON.parse(payload) as IotOrder;
    return parsed?.orderId ? parsed : null;
  } catch {
    return null;
  }
}

export function createIotRouter(prisma: PrismaClient) {
  const router = Router();
  const adapter = getIotAdapter();

  router.get('/devices', async (_req, res) => {
    try {
      const devices = await adapter.listDevices();
      const records = await prisma.campusRecord.findMany({ where: { kind: 'device_status' } });
      const statusMap = new Map(
        records.map((r) => {
          try {
            const payload = JSON.parse(r.payload) as { deviceId?: string; status?: string };
            return [payload.deviceId ?? r.id, payload.status ?? 'online'] as const;
          } catch {
            return [r.id, 'online'] as const;
          }
        }),
      );
      res.json({
        ok: true,
        vendor: adapter.vendor,
        devices: devices.map((d) => ({ ...d, status: statusMap.get(d.id) === 'maintain' ? 'maintain' : d.status })),
      });
    } catch (err) {
      log('error', 'iot', '设备列表获取失败', String(err));
      res.status(502).json({ ok: false, error: '设备服务暂不可用' });
    }
  });

  router.post('/orders', async (req, res) => {
    const body = req.body as {
      campusId?: CampusId;
      deviceId?: string;
      userId?: string;
      amount?: number;
    };
    if (!body?.campusId || !body?.deviceId || !body?.userId) {
      res.status(400).json({ ok: false, error: 'campusId、deviceId、userId 不能为空' });
      return;
    }
    try {
      const order = await adapter.createOrder({
        campusId: body.campusId,
        deviceId: body.deviceId,
        userId: body.userId,
        amount: body.amount,
      });
      await prisma.campusRecord.create({
        data: {
          id: order.orderId,
          kind: ORDER_KIND,
          campusId: order.campusId,
          userId: order.userId,
          payload: JSON.stringify(order),
        },
      });
      log('info', 'iot', `创建设备订单 ${order.orderId}`, { deviceId: order.deviceId, vendor: order.vendor });
      res.json({ ok: true, order });
    } catch (err) {
      log('error', 'iot', '设备下单失败', String(err));
      res.status(502).json({ ok: false, error: '设备下单失败，请稍后再试' });
    }
  });

  router.get('/orders/:orderId', async (req, res) => {
    const { orderId } = req.params;
    try {
      const record = await prisma.campusRecord.findUnique({ where: { id: orderId } });
      if (record?.kind === ORDER_KIND) {
        const order = parseOrder(record.payload);
        if (order) {
          res.json({ ok: true, order });
          return;
        }
      }
      const remote = await adapter.getOrder(orderId);
      if (!remote) {
        res.status(404).json({ ok: false, error: '订单不存在' });
        return;
      }
      res.json({ ok: true, order: remote });
    } catch (err) {
      log('error', 'iot', '订单查询失败', String(err));
      res.status(500).json({ ok: false, error: '订单查询失败' });
    }
  });

  router.post('/webhook/:vendor', async (req, res) => {
    const { vendor } = req.params;
    const secret = (process.env.IOT_WEBHOOK_SECRET ?? '').trim();
    const placeholders = new Set(['', 'change-me', 'your-secret', 'example', 'test', 'xxx']);
    /* 未配置有效密钥时直接拒绝回调，严禁跳过验签 */
    if (!secret || placeholders.has(secret.toLowerCase())) {
      log('warn', 'iot', 'Webhook 已拒绝：IOT_WEBHOOK_SECRET 未配置或仍为示例值');
      res.status(503).json({ ok: false, error: 'Webhook 未启用：请先配置 IOT_WEBHOOK_SECRET' });
      return;
    }
    if (req.header('x-iot-secret') !== secret) {
      res.status(401).json({ ok: false, error: '签名校验失败' });
      return;
    }
    try {
      const result = await adapter.handleWebhook(req.body);
      if (!result) {
        res.status(400).json({ ok: false, error: '回调数据缺少 orderId' });
        return;
      }
      const allowedStatus: IotOrderStatus[] = ['pending', 'accepted', 'running', 'done', 'canceled'];
      if (!allowedStatus.includes(result.status as IotOrderStatus)) {
        res.status(400).json({ ok: false, error: 'status 枚举不合法' });
        return;
      }
      const record = await prisma.campusRecord.findUnique({ where: { id: result.orderId } });
      if (record?.kind === ORDER_KIND) {
        const order = parseOrder(record.payload);
        if (order) {
          const next: IotOrder = {
            ...order,
            status: result.status as IotOrderStatus,
            updatedAt: new Date().toISOString(),
          };
          await prisma.campusRecord.update({
            where: { id: record.id },
            data: { payload: JSON.stringify(next) },
          });
        }
      }
      log('info', 'iot', `${vendor} 回调订单 ${result.orderId} → ${result.status}`);
      res.json({ ok: true, orderId: result.orderId, status: result.status });
    } catch (err) {
      log('error', 'iot', `${vendor} 回调处理失败`, String(err));
      res.status(500).json({ ok: false, error: '回调处理失败' });
    }
  });

  return router;
}
