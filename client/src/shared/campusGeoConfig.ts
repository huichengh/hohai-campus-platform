/**
 * 三校区真实地理基线（高德 GCJ-02 坐标系）
 * 铁律：严禁串校区、严禁园区别名；宿舍楼严格纯数字编号。
 * 全站所有地标 / 食堂 / 定位 / 地图标点必须从此文件取数。
 */

import type { CampusId } from './types';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export type LandmarkCategory =
  | 'canteen'
  | 'teaching'
  | 'library'
  | 'dorm'
  | 'sport'
  | 'gate'
  | 'culture'
  | 'transit'
  | 'food'
  | 'shop';

export interface Landmark extends GeoPoint {
  id: string;
  name: string;
  campusId: CampusId;
  category: LandmarkCategory;
  desc: string;
  stampId?: string;
}

export interface ExternalPoi extends GeoPoint {
  id: string;
  campusId: CampusId;
  name: string;
  category: 'gym' | 'mcd' | 'kfc' | 'metro' | 'mall' | 'station';
  address: string;
}

export interface StampDef {
  id: string;
  name: string;
  campusId: CampusId;
  landmarkId: string;
  motto: string;
  desc: string;
}

export interface CampusGeo {
  id: CampusId;
  name: string;
  shortName: string;
  address: string;
  center: GeoPoint;
  zoom: number;
  accent: string;
  dorms: string[];
  canteens: string[];
  landmarks: Landmark[];
  externals: ExternalPoi[];
}

function dormRange(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `${i + 1}号楼`);
}

export const CAMPUS_GEO: Record<CampusId, CampusGeo> = {
  jiangning: {
    id: 'jiangning',
    name: '江宁校区',
    shortName: '江宁',
    address: '南京市江宁区佛城西路8号',
    center: { lat: 31.916, lng: 118.786 },
    zoom: 16,
    accent: '#004B97',
    dorms: dormRange(26),
    canteens: ['叠翠山食堂', '将军山食堂', '牛首山食堂'],
    landmarks: [
      { id: 'jn_gate', name: '江宁校区东门', campusId: 'jiangning', category: 'gate', lat: 31.9182, lng: 118.7908, desc: '佛城西路主入口，校巴与共享单车集中点' },
      { id: 'jn_lib', name: '江宁图书馆', campusId: 'jiangning', category: 'library', lat: 31.9158, lng: 118.7848, desc: 'AI 余座实时联动，考试周 7:00 开馆' },
      { id: 'jn_boxue', name: '博学楼', campusId: 'jiangning', category: 'teaching', lat: 31.9162, lng: 118.7862, desc: '公共基础课主楼，阶梯教室 101 常排高数' },
      { id: 'jn_zhiyong', name: '致用楼', campusId: 'jiangning', category: 'teaching', lat: 31.9152, lng: 118.7872, desc: '计算机与外语机房，通宵自习热门' },
      { id: 'jn_qinxue', name: '勤学楼', campusId: 'jiangning', category: 'teaching', lat: 31.9172, lng: 118.7878, desc: '水利水电专业课教学楼' },
      { id: 'jn_lixue', name: '励学楼', campusId: 'jiangning', category: 'teaching', lat: 31.914, lng: 118.785, desc: '考研自习集中楼，晚间 22:30 闭楼' },
      { id: 'jn_zhigao', name: '致高楼', campusId: 'jiangning', category: 'teaching', lat: 31.917, lng: 118.782, desc: '实验教学中心，水利科创基地' },
      { id: 'jn_sport', name: '文体中心', campusId: 'jiangning', category: 'sport', lat: 31.9128, lng: 118.7832, desc: '健美操队训练馆与室内篮球场' },
      { id: 'jn_diecuishan', name: '叠翠山食堂', campusId: 'jiangning', category: 'canteen', lat: 31.9145, lng: 118.7845, desc: '三层大食堂，二楼自选菜牌最早上新', stampId: 'stamp_jn' },
      { id: 'jn_jiangjunshan', name: '将军山食堂', campusId: 'jiangning', category: 'canteen', lat: 31.9178, lng: 118.7835, desc: '靠近教学区，午餐高峰 11:50 最拥挤' },
      { id: 'jn_niushoushan', name: '牛首山食堂', campusId: 'jiangning', category: 'canteen', lat: 31.9132, lng: 118.7888, desc: '清真窗口与面食专区，营业至 22:00' },
      { id: 'jn_dorm1', name: '1号楼', campusId: 'jiangning', category: 'dorm', lat: 31.9136, lng: 118.7821, desc: '学生宿舍区（纯数字编号，无园区别名）' },
      { id: 'jn_dorm7', name: '7号楼', campusId: 'jiangning', category: 'dorm', lat: 31.9126, lng: 118.7834, desc: '学生宿舍区（纯数字编号，无园区别名）' },
      { id: 'jn_dorm12', name: '12号楼', campusId: 'jiangning', category: 'dorm', lat: 31.9118, lng: 118.7846, desc: '学生宿舍区（纯数字编号，无园区别名）' },
      { id: 'jn_dorm20', name: '20号楼', campusId: 'jiangning', category: 'dorm', lat: 31.9108, lng: 118.7862, desc: '学生宿舍区（纯数字编号，无园区别名）' },
    ],
    externals: [
      { id: 'jn_subway', name: '地铁 S1 河海大学·佛城西路站', campusId: 'jiangning', category: 'metro', lat: 31.9184, lng: 118.7808, address: 'S1 机场线，3 号口出站步行入校' },
      { id: 'jn_mcd', name: '麦当劳（佛城西路店）', campusId: 'jiangning', category: 'mcd', lat: 31.9182, lng: 118.7956, address: '佛城西路 99 号，东门步行可达' },
      { id: 'jn_kfc', name: '肯德基（百家湖店）', campusId: 'jiangning', category: 'kfc', lat: 31.9252, lng: 118.818, address: '百家湖商圈，周末聚餐常去' },
      { id: 'jn_gym', name: '江宁体育中心健身馆', campusId: 'jiangning', category: 'gym', lat: 31.9356, lng: 118.8092, address: '胜太路，持学生证有折扣' },
      { id: 'jn_mall', name: '百家湖 1912 街区', campusId: 'jiangning', category: 'mall', lat: 31.9268, lng: 118.8212, address: '夜间聚餐与观影聚集地' },
    ],
  },
  xikanglu: {
    id: 'xikanglu',
    name: '西康路校区',
    shortName: '西康路',
    address: '南京市鼓楼区西康路1号',
    center: { lat: 32.058, lng: 118.758 },
    zoom: 17,
    accent: '#00A6D6',
    dorms: dormRange(8),
    canteens: ['金水餐厅', '学生城食堂'],
    landmarks: [
      { id: 'xk_gate', name: '西康路主校门', campusId: 'xikanglu', category: 'gate', lat: 32.0575, lng: 118.7618, desc: '西康路 1 号，1915 年河海工程专门学校办学旧址所在，门口即地铁与公交枢纽', stampId: 'stamp_xk_1915' },
      { id: 'xk_wentian', name: '闻天馆', campusId: 'xikanglu', category: 'teaching', lat: 32.0592, lng: 118.7572, desc: '水利工程重点实验室与学术报告厅' },
      { id: 'xk_gongcheng', name: '工程馆', campusId: 'xikanglu', category: 'teaching', lat: 32.0583, lng: 118.7562, desc: '港航与土木专业课程主阵地' },
      { id: 'xk_shuili', name: '水利馆', campusId: 'xikanglu', category: 'teaching', lat: 32.057, lng: 118.7553, desc: '水文水资源实验中心' },
      { id: 'xk_beijiao', name: '北教', campusId: 'xikanglu', category: 'teaching', lat: 32.0598, lng: 118.7562, desc: '公共课与通识选修课教学楼' },
      { id: 'xk_lib', name: '图书馆旋转楼梯(1986)', campusId: 'xikanglu', category: 'library', lat: 32.0578, lng: 118.7586, desc: '1986 年落成的旋转楼梯，河海人共同的毕业打卡点', stampId: 'stamp_xk_lib' },
      { id: 'xk_hall', name: '河海会堂', campusId: 'xikanglu', category: 'culture', lat: 32.0566, lng: 118.7588, desc: '校庆晚会与社团年度展演主场' },
      { id: 'xk_zhang', name: '张闻天陈列馆', campusId: 'xikanglu', category: 'culture', lat: 32.0588, lng: 118.7596, desc: '河海校友、老一辈革命家张闻天生平陈列' },
      { id: 'xk_jinshui', name: '金水餐厅', campusId: 'xikanglu', category: 'canteen', lat: 32.0572, lng: 118.7577, desc: '老校区人气食堂，金水小笼常年排队' },
      { id: 'xk_xueshengcheng', name: '学生城食堂', campusId: 'xikanglu', category: 'canteen', lat: 32.0596, lng: 118.7593, desc: '靠近宿舍区，晚餐 17:30 开餐' },
      { id: 'xk_dorm1', name: '1号楼', campusId: 'xikanglu', category: 'dorm', lat: 32.0592, lng: 118.7602, desc: '学生宿舍区（纯数字编号）' },
      { id: 'xk_dorm5', name: '5号楼', campusId: 'xikanglu', category: 'dorm', lat: 32.0584, lng: 118.7612, desc: '学生宿舍区（纯数字编号）' },
      { id: 'xk_dorm8', name: '8号楼', campusId: 'xikanglu', category: 'dorm', lat: 32.0576, lng: 118.762, desc: '学生宿舍区（纯数字编号）' },
      { id: 'xk_sport', name: '西康路运动场', campusId: 'xikanglu', category: 'sport', lat: 32.0562, lng: 118.7596, desc: '足球约球与夜跑主场' },
    ],
    externals: [
      { id: 'xk_metro', name: '地铁 4 号线云南路站', campusId: 'xikanglu', category: 'metro', lat: 32.0588, lng: 118.7735, address: '4 号线，2 号口步行约 1.2km' },
      { id: 'xk_mcd', name: '麦当劳（广州路店）', campusId: 'xikanglu', category: 'mcd', lat: 32.0552, lng: 118.7668, address: '广州路 140 号' },
      { id: 'xk_kfc', name: '肯德基（宁海路店）', campusId: 'xikanglu', category: 'kfc', lat: 32.0562, lng: 118.7702, address: '宁海路商圈' },
      { id: 'xk_gym', name: '五台山体育馆', campusId: 'xikanglu', category: 'gym', lat: 32.0528, lng: 118.7658, address: '广州路 173 号，游泳馆学生票' },
      { id: 'xk_mall', name: '新城市广场', campusId: 'xikanglu', category: 'mall', lat: 32.0532, lng: 118.7712, address: '草场门大街，地铁直达' },
    ],
  },
  changzhou: {
    id: 'changzhou',
    name: '常州校区',
    shortName: '常州',
    address: '常州市金坛区河海大道1915号',
    center: { lat: 31.716, lng: 119.566 },
    zoom: 16,
    accent: '#0B84C0',
    dorms: dormRange(12),
    canteens: ['金坛一食堂', '金坛二食堂', '三食堂（54号楼）'],
    landmarks: [
      { id: 'cz_gate', name: '常州校区南门', campusId: 'changzhou', category: 'gate', lat: 31.7128, lng: 119.5658, desc: '河海大道 1915 号，页眉彩蛋「致敬 1915」' },
      { id: 'cz_lib', name: '“河”字形中心图书馆', campusId: 'changzhou', category: 'library', lat: 31.7166, lng: 119.5652, desc: '建筑平面呈“河”字，长荡湖畔地标' },
      { id: 'cz_shuyuan', name: '中央书院', campusId: 'changzhou', category: 'teaching', lat: 31.7172, lng: 119.5672, desc: '通识教育与书院制研讨空间' },
      { id: 'cz_art', name: '艺术楼', campusId: 'changzhou', category: 'culture', lat: 31.7148, lng: 119.5676, desc: '大学生艺术团与摄影展常设场地' },
      { id: 'cz_avenue', name: '三食堂前景观大道', campusId: 'changzhou', category: 'culture', lat: 31.7152, lng: 119.5638, desc: '秋季双选会地标，百余家企业进校' },
      { id: 'cz_cant1', name: '金坛一食堂', campusId: 'changzhou', category: 'canteen', lat: 31.7178, lng: 119.5642, desc: '含金坛茶韵美食专区，早茶 6:30 开档', stampId: 'stamp_cz' },
      { id: 'cz_cant2', name: '金坛二食堂', campusId: 'changzhou', category: 'canteen', lat: 31.7162, lng: 119.5682, desc: '自选称重与铁板窗口，晚餐最热' },
      { id: 'cz_cant3', name: '三食堂（54号楼）', campusId: 'changzhou', category: 'canteen', lat: 31.7148, lng: 119.5644, desc: '54 号楼一层，靠近景观大道与双选会现场' },
      { id: 'cz_dorm2', name: '2号楼', campusId: 'changzhou', category: 'dorm', lat: 31.7158, lng: 119.5612, desc: '学生宿舍区（纯数字编号）' },
      { id: 'cz_dorm6', name: '6号楼', campusId: 'changzhou', category: 'dorm', lat: 31.7146, lng: 119.5618, desc: '学生宿舍区（纯数字编号）' },
      { id: 'cz_dorm12', name: '12号楼', campusId: 'changzhou', category: 'dorm', lat: 31.7134, lng: 119.5626, desc: '学生宿舍区（纯数字编号）' },
      { id: 'cz_sport', name: '长荡湖体育场', campusId: 'changzhou', category: 'sport', lat: 31.7192, lng: 119.5602, desc: '田径场与足球场，健美操晨训点' },
    ],
    externals: [
      { id: 'cz_station', name: '沪宁沿江高铁金坛站', campusId: 'changzhou', category: 'station', lat: 31.7448, lng: 119.5318, address: '金坛站，校车与公交接驳约 25 分钟' },
      { id: 'cz_mcd', name: '麦当劳（金坛吾悦广场店）', campusId: 'changzhou', category: 'mcd', lat: 31.7398, lng: 119.5748, address: '吾悦广场 1 层' },
      { id: 'cz_kfc', name: '肯德基（金坛华城店）', campusId: 'changzhou', category: 'kfc', lat: 31.7228, lng: 119.5588, address: '华城路商业街' },
      { id: 'cz_gym', name: '金坛区体育馆', campusId: 'changzhou', category: 'gym', lat: 31.7288, lng: 119.5788, address: '金坛区体育馆，羽毛球场可预约' },
      { id: 'cz_mall', name: '金坛吾悦广场', campusId: 'changzhou', category: 'mall', lat: 31.7398, lng: 119.5748, address: '周末首选商圈' },
    ],
  },
};

export const CAMPUS_LIST: CampusGeo[] = [CAMPUS_GEO.jiangning, CAMPUS_GEO.xikanglu, CAMPUS_GEO.changzhou];

export const STAMPS: StampDef[] = [
  {
    id: 'stamp_jn',
    name: '叠翠干饭王',
    campusId: 'jiangning',
    landmarkId: 'jn_diecuishan',
    motto: '河海不择细流，故能就其深',
    desc: '在江宁叠翠山食堂前点亮，记录三层大食堂的第一缕饭香。',
  },
  {
    id: 'stamp_xk_1915',
    name: '1915初心',
    campusId: 'xikanglu',
    landmarkId: 'xk_gate',
    motto: '1915 · 河海工程专门学校',
    desc: '西康路主校门前点亮，回望 1915 年河海工程专门学校的办学初心。',
  },
  {
    id: 'stamp_xk_lib',
    name: '西康旋转楼梯',
    campusId: 'xikanglu',
    landmarkId: 'xk_lib',
    motto: '我饮河海一滴水，我献祖国一生情',
    desc: '西康路图书馆旋转楼梯，1986 年至今的河海记忆。',
  },
  {
    id: 'stamp_cz',
    name: '金坛茶韵',
    campusId: 'changzhou',
    landmarkId: 'cz_cant1',
    motto: '严格要求 · 勇于探索',
    desc: '金坛一食堂「金坛茶韵」美食专区前点亮，长荡湖畔的早茶香气。',
  },
];

export const CATEGORY_LABEL: Record<LandmarkCategory, string> = {
  canteen: '食堂',
  teaching: '教学楼',
  library: '图书馆',
  dorm: '宿舍楼',
  sport: '运动场馆',
  gate: '校门',
  culture: '文化地标',
  transit: '交通',
  food: '美食',
  shop: '商店',
};

export function getCampus(id: CampusId): CampusGeo {
  return CAMPUS_GEO[id];
}

export function getCanteenNames(id: CampusId): string[] {
  return CAMPUS_GEO[id].canteens;
}

export function getDormBuildings(id: CampusId): string[] {
  return CAMPUS_GEO[id].dorms;
}

export function findLandmark(landmarkId: string): Landmark | undefined {
  return CAMPUS_LIST.flatMap((c) => c.landmarks).find((l) => l.id === landmarkId);
}

export function findStampLandmarks(campusId: CampusId): Landmark[] {
  return CAMPUS_GEO[campusId].landmarks.filter((l) => !!l.stampId);
}

export function allStampLandmarks(): Landmark[] {
  return CAMPUS_LIST.flatMap((c) => c.landmarks.filter((l) => !!l.stampId));
}

/** 与高德一致的 GCJ-02 近似 Haversine 距离（公里） */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const R = 6371.0088;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function walkMinutes(km: number): number {
  return Math.max(1, Math.round((km / 4.5) * 60));
}

export function bikeMinutes(km: number): number {
  return Math.max(1, Math.round((km / 12) * 60));
}

export function amapNavUrl(name: string, point: GeoPoint): string {
  return `https://uri.amap.com/marker?position=${point.lng},${point.lat}&name=${encodeURIComponent(name)}&coordinate=gaode&callnative=1`;
}
