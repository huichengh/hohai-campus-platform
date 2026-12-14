/** 服务端种子数据（与 client/src/shared/seedData.ts 精简一致） */

import type { CampusId, IotDeviceType, IotDeviceStatus, RoleId } from './types';

export interface SeedUser {
  id: string;
  name: string;
  role: RoleId;
  homeCampusId: CampusId;
  dormBuilding: string;
  studentNo: string;
  college: string;
  avatarSkin: number;
}

export const SEED_USERS: SeedUser[] = [
  {
    id: 'user_student_1',
    name: '海宝同学',
    role: 'student',
    homeCampusId: 'jiangning',
    dormBuilding: '3号楼',
    studentNo: '2024010101',
    college: '水利水电学院',
    avatarSkin: 0,
  },
  {
    id: 'user_staff_1',
    name: '后勤王师傅',
    role: 'staff',
    homeCampusId: 'jiangning',
    dormBuilding: '后勤保障处',
    studentNo: 'STAFF-2048',
    college: '后勤保障处 · 食堂 / 宿管 / 物业',
    avatarSkin: 1,
  },
  {
    id: 'user_teacher_1',
    name: '张教授',
    role: 'teacher',
    homeCampusId: 'xikanglu',
    dormBuilding: '闻天馆',
    studentNo: 'T-1986',
    college: '水文水资源学院',
    avatarSkin: 2,
  },
];

export interface SeedIotDevice {
  id: string;
  campusId: CampusId;
  name: string;
  type: IotDeviceType;
  building: string;
  status: IotDeviceStatus;
}

export const IOT_DEVICE_SEED: SeedIotDevice[] = [
  { id: 'dev_jn_washer', campusId: 'jiangning', name: '洗衣机', type: 'washer', building: '3号楼洗衣房', status: 'online' },
  { id: 'dev_jn_printer_dorm', campusId: 'jiangning', name: '自助打印机', type: 'printer', building: '3号楼大厅', status: 'online' },
  { id: 'dev_jn_printer', campusId: 'jiangning', name: '自助打印机', type: 'printer', building: '图书馆 1F', status: 'online' },
  { id: 'dev_jn_coffee_bx', campusId: 'jiangning', name: '自动咖啡机', type: 'coffee', building: '博学楼大厅', status: 'maintain' },
  { id: 'dev_jn_coffee_zy', campusId: 'jiangning', name: '自动咖啡机', type: 'coffee', building: '致用楼大厅', status: 'online' },
  { id: 'dev_xk_washer', campusId: 'xikanglu', name: '洗衣机', type: 'washer', building: '6号楼洗衣房', status: 'maintain' },
  { id: 'dev_xk_printer_dorm', campusId: 'xikanglu', name: '自助打印机', type: 'printer', building: '6号楼大厅', status: 'online' },
  { id: 'dev_xk_printer', campusId: 'xikanglu', name: '自助打印机', type: 'printer', building: '图书馆 2F', status: 'online' },
  { id: 'dev_xk_coffee', campusId: 'xikanglu', name: '自动咖啡机', type: 'coffee', building: '闻天馆大厅', status: 'online' },
  { id: 'dev_cz_washer', campusId: 'changzhou', name: '洗衣机', type: 'washer', building: '5号楼洗衣房', status: 'online' },
  { id: 'dev_cz_printer_dorm', campusId: 'changzhou', name: '自助打印机', type: 'printer', building: '5号楼大厅', status: 'online' },
  { id: 'dev_cz_printer', campusId: 'changzhou', name: '自助打印机', type: 'printer', building: '图书馆 1F', status: 'online' },
  { id: 'dev_cz_coffee', campusId: 'changzhou', name: '自动咖啡机', type: 'coffee', building: '中央书院大厅', status: 'maintain' },
];

export interface SeedDormNotice {
  id: string;
  campusId: CampusId;
  building: string;
  type: 'water' | 'inspect' | 'safety' | 'care';
  title: string;
  content: string;
  urgent: boolean;
}

export const DORM_NOTICE_SEED: SeedDormNotice[] = [
  {
    id: 'rec_notice_1',
    campusId: 'jiangning',
    building: '3号楼',
    type: 'water',
    title: '3号楼今晚 23:00-次日 02:00 停水检修',
    content: '因二次供水泵房检修，3号楼 4-9 层将短时停水，请提前储水，检修完成后自动恢复。',
    urgent: true,
  },
  {
    id: 'rec_notice_2',
    campusId: 'jiangning',
    building: '全校区宿舍',
    type: 'safety',
    title: '警惕冒充辅导员收取「资料费」的诈骗',
    content: '近期有陌生账号冒充辅导员在群内收费，学校不会通过私人收款码收取任何费用，请勿转账并及时上报宿管。',
    urgent: false,
  },
  {
    id: 'rec_notice_3',
    campusId: 'xikanglu',
    building: '全校区宿舍',
    type: 'inspect',
    title: '西康路校区本周四晚卫生查寝',
    content: '本周四 21:00-22:30 进行宿舍卫生与安全用电检查，请保持通道畅通，勿使用大功率电器。',
    urgent: false,
  },
  {
    id: 'rec_notice_4',
    campusId: 'changzhou',
    building: '5号楼',
    type: 'care',
    title: '常州校区 5号楼洗衣房周末延时开放',
    content: '本周六、周日洗衣房延长至 23:30，请错峰使用并保管好个人衣物。',
    urgent: false,
  },
];
