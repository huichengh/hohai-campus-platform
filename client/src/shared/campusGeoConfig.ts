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
  /** 标志性建筑正式名称 */
  buildingName: string;
  /** 高德官方 POI 检索词（关键词检索直达，不依赖经纬度打点） */
  amapQuery: string;
  /** 点亮奖励浪花分值 */
  points: number;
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
    center: { lat: 31.9152, lng: 118.7858 },
    zoom: 16,
    accent: '#004B97',
    dorms: dormRange(26),
    canteens: ['叠翠山食堂', '将军山食堂', '牛首山食堂'],
    /* 仅保留 3 大标志性地标，与「水韵青春」等印章一一对应 */
    landmarks: [
      { id: 'jn_gate_south', name: '佛城西路礼仪南门与校训石', campusId: 'jiangning', category: 'gate', lat: 31.91155, lng: 118.78599, desc: '佛城西路 8 号礼仪主校门，校训巨石与迎宾中轴起点。', stampId: 'stamp_jn_gate' },
      { id: 'jn_lib', name: '逸夫图书馆与东湖亲水平台', campusId: 'jiangning', category: 'library', lat: 31.91352, lng: 118.78575, desc: '江宁校区中轴核心建筑，临东湖水景而立的知识灯塔。', stampId: 'stamp_jn_lib' },
      { id: 'jn_sport', name: '江宁文体中心与水韵广场', campusId: 'jiangning', category: 'sport', lat: 31.91535, lng: 118.78365, desc: '迎新晚会、大型赛事与河海学子青春集结的核心地标。', stampId: 'stamp_jn' },
    ],
    externals: [
      { id: 'jn_subway', name: '地铁 S1 河海大学·佛城西路站', campusId: 'jiangning', category: 'metro', lat: 31.91409, lng: 118.79137, address: '佛城西路与将军大道交叉口，3 号口出站步行入校' },
      { id: 'jn_mcd', name: '麦当劳（佛城西路店）', campusId: 'jiangning', category: 'mcd', lat: 31.91385, lng: 118.79325, address: '佛城西路商圈，东门步行可达' },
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
    center: { lat: 32.0578, lng: 118.7588 },
    zoom: 17,
    accent: '#00A6D6',
    dorms: dormRange(8),
    canteens: ['金水餐厅', '学生城食堂'],
    landmarks: [
      { id: 'xk_gate', name: '西康路一号主校门', campusId: 'xikanglu', category: 'gate', lat: 32.05745, lng: 118.76135, desc: '百年河海办学起点，镌刻中国水利高等教育初心。', stampId: 'stamp_xk_1915' },
      { id: 'xk_lib', name: '图书馆旋转楼梯（1986）', campusId: 'xikanglu', category: 'library', lat: 32.05815, lng: 118.75845, desc: '1986 年落成的标志性旋转楼梯，几代河海人的毕业打卡地标。', stampId: 'stamp_xk_lib' },
      { id: 'xk_wentian', name: '闻天馆与张闻天铜像广场', campusId: 'xikanglu', category: 'teaching', lat: 32.05785, lng: 118.75965, desc: '纪念河海杰出校友张闻天，水利工程科研与学术殿堂。', stampId: 'stamp_xk_wentian' },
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
    center: { lat: 31.6768, lng: 119.5765 },
    zoom: 16,
    accent: '#0B84C0',
    dorms: dormRange(12),
    canteens: ['金坛一食堂', '金坛二食堂', '三食堂（54号楼）'],
    landmarks: [
      { id: 'cz_gate', name: '河海大道 1915 号礼仪南门', campusId: 'changzhou', category: 'gate', lat: 31.67325, lng: 119.57647, desc: '以门牌号“河海大道 1915 号”致敬建校元年的新校区正门。', stampId: 'stamp_cz_gate' },
      { id: 'cz_lib', name: '“河”字形中心图书馆', campusId: 'changzhou', category: 'library', lat: 31.67685, lng: 119.57648, desc: '建筑俯瞰呈汉字“河”与水波造型，长荡湖畔标志性核心岛。', stampId: 'stamp_cz_lib' },
      { id: 'cz_shuyuan', name: '中央书院与滨水景观中轴', campusId: 'changzhou', category: 'teaching', lat: 31.67815, lng: 119.57785, desc: '新工科书院制教学研讨空间与环岛水系交汇地标。', stampId: 'stamp_cz' },
    ],
    externals: [
      { id: 'cz_station', name: '沪宁沿江高铁金坛站', campusId: 'changzhou', category: 'station', lat: 31.69742, lng: 119.53938, address: '金坛站，校车与公交接驳约 25 分钟' },
      { id: 'cz_mcd', name: '麦当劳（金坛吾悦广场店）', campusId: 'changzhou', category: 'mcd', lat: 31.7398, lng: 119.5748, address: '吾悦广场 1 层' },
      { id: 'cz_kfc', name: '肯德基（金坛华城店）', campusId: 'changzhou', category: 'kfc', lat: 31.7228, lng: 119.5588, address: '华城路商业街' },
      { id: 'cz_gym', name: '金坛区体育馆', campusId: 'changzhou', category: 'gym', lat: 31.7288, lng: 119.5788, address: '金坛区体育馆，羽毛球场可预约' },
      { id: 'cz_mall', name: '金坛吾悦广场', campusId: 'changzhou', category: 'mall', lat: 31.7398, lng: 119.5748, address: '周末首选商圈' },
    ],
  },
};

export const CAMPUS_LIST: CampusGeo[] = [CAMPUS_GEO.jiangning, CAMPUS_GEO.xikanglu, CAMPUS_GEO.changzhou];

/* 三校区 9 大标志性地标印章：每校区 3 枚，点亮 +10 / +15 浪花，集齐额外 +30 */
export const STAMPS: StampDef[] = [
  {
    id: 'stamp_xk_1915',
    name: '1915 初心',
    campusId: 'xikanglu',
    landmarkId: 'xk_gate',
    buildingName: '西康路一号主校门',
    amapQuery: '河海大学西康路校区1号门',
    points: 10,
    motto: '1915 · 河海工程专门学校',
    desc: '百年河海办学起点，镌刻中国水利高等教育初心。',
  },
  {
    id: 'stamp_xk_lib',
    name: '旋转楼梯记忆',
    campusId: 'xikanglu',
    landmarkId: 'xk_lib',
    buildingName: '图书馆旋转楼梯（1986）',
    amapQuery: '河海大学西康路校区图书馆',
    points: 10,
    motto: '我饮河海一滴水，我献祖国一生情',
    desc: '1986 年落成的标志性旋转楼梯，几代河海人的毕业打卡地标。',
  },
  {
    id: 'stamp_xk_wentian',
    name: '闻天风骨',
    campusId: 'xikanglu',
    landmarkId: 'xk_wentian',
    buildingName: '闻天馆与张闻天铜像广场',
    amapQuery: '河海大学西康路校区闻天馆',
    points: 15,
    motto: '实事求是 · 严格要求',
    desc: '纪念河海杰出校友张闻天，水利工程科研与学术殿堂。',
  },
  {
    id: 'stamp_jn_gate',
    name: '佛城启航',
    campusId: 'jiangning',
    landmarkId: 'jn_gate_south',
    buildingName: '佛城西路礼仪南门与校训石',
    amapQuery: '河海大学江宁校区南门',
    points: 10,
    motto: '艰苦朴素 · 实事求是 · 严格要求 · 勇于探索',
    desc: '佛城西路 8 号礼仪主校门，校训巨石与迎宾中轴起点。',
  },
  {
    id: 'stamp_jn_lib',
    name: '东湖书影',
    campusId: 'jiangning',
    landmarkId: 'jn_lib',
    buildingName: '逸夫图书馆与东湖亲水平台',
    amapQuery: '河海大学江宁校区江宁图书馆',
    points: 15,
    motto: '河海不择细流，故能就其深',
    desc: '江宁校区中轴核心建筑，临东湖水景而立的知识灯塔。',
  },
  {
    id: 'stamp_jn',
    name: '水韵青春',
    campusId: 'jiangning',
    landmarkId: 'jn_sport',
    buildingName: '江宁文体中心与水韵广场',
    amapQuery: '河海大学江宁校区文体中心',
    points: 10,
    motto: '乘风破浪 · 奔涌向前',
    desc: '迎新晚会、大型赛事与河海学子青春集结的核心地标。',
  },
  {
    id: 'stamp_cz_gate',
    name: '致敬 1915',
    campusId: 'changzhou',
    landmarkId: 'cz_gate',
    buildingName: '河海大道 1915 号礼仪南门',
    amapQuery: '河海大学常州新校区南门',
    points: 10,
    motto: '百十河海 · 薪火相传',
    desc: '以门牌号“河海大道 1915 号”致敬建校元年的新校区正门。',
  },
  {
    id: 'stamp_cz_lib',
    name: '水韵“河”图',
    campusId: 'changzhou',
    landmarkId: 'cz_lib',
    buildingName: '“河”字形中心图书馆',
    amapQuery: '河海大学常州新校区图书馆',
    points: 15,
    motto: '上善若水 · 厚德载物',
    desc: '建筑俯瞰呈汉字“河”与水波造型，长荡湖畔标志性核心岛。',
  },
  {
    id: 'stamp_cz',
    name: '长荡新章',
    campusId: 'changzhou',
    landmarkId: 'cz_shuyuan',
    buildingName: '中央书院与滨水景观中轴',
    amapQuery: '河海大学常州新校区',
    points: 10,
    motto: '严格要求 · 勇于探索',
    desc: '新工科书院制教学研讨空间与环岛水系交汇地标。',
  },
];

export function getCampus(id: CampusId): CampusGeo {
  return CAMPUS_GEO[id];
}

export function getCanteenNames(id: CampusId): string[] {
  return CAMPUS_GEO[id].canteens;
}

export function getDormBuildings(id: CampusId): string[] {
  return CAMPUS_GEO[id].dorms;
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

export function amapNavUrl(name: string, point: GeoPoint): string {
  return `https://uri.amap.com/marker?position=${point.lng},${point.lat}&name=${encodeURIComponent(name)}&coordinate=gaode&callnative=1`;
}

/** 高德关键词检索：无需经纬度打点即可精准定位官方建筑 */
export function amapSearchUrl(keyword: string): string {
  return `https://uri.amap.com/search?keyword=${encodeURIComponent(keyword)}&callnative=1`;
}

/* --------------------- 高德 GCJ-02 ↔ OSM WGS-84 纠偏（零依赖纯数学） --------------------- */

const GCJ_A = 6378245.0;
const GCJ_EE = 0.00669342162296594323;

function outOfChina(lat: number, lng: number): boolean {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}

function transformLat(x: number, y: number): number {
  let ret = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLng(x: number, y: number): number {
  let ret = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

function wgs84ToGcj02(point: GeoPoint): GeoPoint {
  if (outOfChina(point.lat, point.lng)) return { ...point };
  let dLat = transformLat(point.lng - 105.0, point.lat - 35.0);
  let dLng = transformLng(point.lng - 105.0, point.lat - 35.0);
  const radLat = (point.lat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - GCJ_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((GCJ_A * (1 - GCJ_EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((GCJ_A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { lat: point.lat + dLat, lng: point.lng + dLng };
}

/** GCJ-02 → WGS-84：仅用于 OSM 底图渲染，导航跳转仍使用原始 GCJ-02 坐标 */
export function gcj02ToWgs84(point: GeoPoint): GeoPoint {
  let wgs: GeoPoint = { ...point };
  for (let i = 0; i < 3; i += 1) {
    const back = wgs84ToGcj02(wgs);
    wgs = { lat: wgs.lat + (point.lat - back.lat), lng: wgs.lng + (point.lng - back.lng) };
  }
  return {
    lat: Math.round(wgs.lat * 100000) / 100000,
    lng: Math.round(wgs.lng * 100000) / 100000,
  };
}
