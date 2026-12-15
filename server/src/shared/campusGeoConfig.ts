/** 三校区真实地理基线（GCJ-02）与服务端精简同步版 */

import type { CampusId } from './types';

export interface CampusMeta {
  id: CampusId;
  name: string;
  short: string;
  center: { lat: number; lng: number };
  dormCount: number;
  canteens: string[];
  landmarks: string[];
}

export const CAMPUS_META: Record<CampusId, CampusMeta> = {
  jiangning: {
    id: 'jiangning',
    name: '江宁校区',
    short: '江宁',
    center: { lat: 31.9152, lng: 118.7858 },
    dormCount: 26,
    canteens: ['叠翠山食堂', '将军山食堂', '牛首山食堂'],
    landmarks: ['叠翠山', '将军山', '牛首山', '博学楼', '致用楼', '勤学楼', '励学楼', '致高楼'],
  },
  xikanglu: {
    id: 'xikanglu',
    name: '西康路校区',
    short: '西康路',
    center: { lat: 32.0578, lng: 118.7588 },
    dormCount: 8,
    canteens: ['金水餐厅', '学生城食堂'],
    landmarks: ['闻天馆', '工程馆', '水利馆', '北教', '图书馆旋转楼梯 1986', '河海会堂', '张闻天陈列馆'],
  },
  changzhou: {
    id: 'changzhou',
    name: '常州校区',
    short: '常州',
    center: { lat: 31.6768, lng: 119.5765 },
    dormCount: 12,
    canteens: ['金坛一食堂', '金坛二食堂', '三食堂（54号楼）'],
    landmarks: ['“河”字图书馆', '中央书院', '公共教学楼 A 栋', '公共教学楼 B 栋', '艺术楼', '三食堂前景观大道'],
  },
};

/** 纯数字宿舍编号：1号楼 ~ N号楼，严禁园区别名 */
export function dormBuildings(campusId: CampusId): string[] {
  return Array.from({ length: CAMPUS_META[campusId].dormCount }, (_, i) => `${i + 1}号楼`);
}
