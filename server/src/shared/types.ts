/** 服务端精简共享类型：与 client/src/shared/types.ts 保持同构 */

export type CampusId = 'jiangning' | 'xikanglu' | 'changzhou';
export type RoleId = 'student' | 'staff' | 'teacher';
export type IotDeviceType = 'washer' | 'printer' | 'coffee';
export type IotDeviceStatus = 'online' | 'maintain';
export type IotOrderStatus = 'pending' | 'accepted' | 'running' | 'done' | 'canceled';

export interface IotDevice {
  id: string;
  campusId: CampusId;
  name: string;
  type: IotDeviceType;
  building: string;
  status: IotDeviceStatus;
  updatedAt: string;
}

export interface IotOrder {
  orderId: string;
  campusId: CampusId;
  deviceId: string;
  deviceType: IotDeviceType;
  userId: string;
  vendor: string;
  status: IotOrderStatus;
  amount: number;
  createdAt: string;
  updatedAt: string;
}
