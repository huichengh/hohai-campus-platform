/** 校内实时数据模拟层：AI 余座预测、校巴倒计时、电单车余量、拥挤度趋势 */

import type { CampusId, CrowdingLevel } from './types';
import { CAMPUS_GEO } from './campusGeoConfig';

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function hourNow(): number {
  const d = new Date();
  return d.getHours() + d.getMinutes() / 60;
}

export interface LibrarySeat {
  id: string;
  name: string;
  total: number;
  available: number;
  trend: 'up' | 'down' | 'flat';
  aiTip: string;
  openText: string;
}

export function getLibrarySeats(campusId: CampusId): LibrarySeat[] {
  const base: Record<CampusId, { id: string; name: string; total: number; open: string }[]> = {
    jiangning: [
      { id: 'lib_jn_main', name: '江宁图书馆 主馆', total: 1200, open: '07:00-22:30' },
      { id: 'lib_jn_3f', name: '江宁图书馆 3F 静音区', total: 360, open: '07:00-22:30' },
      { id: 'lib_jn_lx', name: '励学楼自习室', total: 240, open: '07:30-22:30' },
    ],
    xikanglu: [
      { id: 'lib_xk_main', name: '西康路图书馆', total: 620, open: '07:30-22:00' },
      { id: 'lib_xk_rot', name: '旋转楼梯阅览区(1986)', total: 120, open: '08:00-21:30' },
      { id: 'lib_xk_beijiao', name: '北教晚自习教室', total: 180, open: '18:00-22:30' },
    ],
    changzhou: [
      { id: 'lib_cz_main', name: '“河”字形中心图书馆', total: 900, open: '07:00-22:30' },
      { id: 'lib_cz_shuyuan', name: '中央书院研讨间', total: 150, open: '08:00-22:00' },
      { id: 'lib_cz_art', name: '艺术楼自习区', total: 120, open: '08:00-22:00' },
    ],
  };
  const h = hourNow();
  const peak = h >= 8 && h <= 21 ? 1 : 0.35;
  return base[campusId].map((lib, idx) => {
    const noise = hash(idx + Math.floor(h) + campusId.length);
    const occupiedRatio = Math.min(0.98, (0.42 + noise * 0.45) * peak + (h > 18 && h < 21.5 ? 0.12 : 0));
    const available = Math.max(2, Math.round(lib.total * (1 - occupiedRatio)));
    const trend = noise > 0.62 ? 'down' : noise < 0.32 ? 'up' : 'flat';
    return {
      id: lib.id,
      name: lib.name,
      total: lib.total,
      available,
      trend,
      openText: lib.open,
      aiTip:
        available > lib.total * 0.35
          ? '当前余位充裕，AI 预测未来 40 分钟仍可轻松就座'
          : available > lib.total * 0.15
            ? '余位偏紧，建议 20 分钟内前往或改选同校区其他自习点'
            : '接近饱和，AI 建议错峰至 13:00 或改选邻座区',
    };
  });
}

export interface BusRoute {
  id: string;
  name: string;
  from: string;
  to: string;
  nextMinutes: number;
  interval: number;
  price: string;
  tag: string;
}

export function getBusRoutes(campusId: CampusId): BusRoute[] {
  const minute = new Date().getMinutes();
  const common: Record<CampusId, BusRoute[]> = {
    jiangning: [
      { id: 'b_jn_1', name: '校内环线', from: '东门', to: '宿舍区 7号楼', nextMinutes: 3 + (minute % 5), interval: 8, price: '免费', tag: '高频' },
      { id: 'b_jn_2', name: '江宁 → 西康路', from: '江宁校区东门', to: '西康路校区', nextMinutes: 18 + (minute % 12), interval: 30, price: '3 元', tag: '跨校区' },
      { id: 'b_jn_3', name: '江宁 → 常州校区', from: '江宁校区东门', to: '常州校区南门', nextMinutes: 46 + (minute % 20), interval: 60, price: '18 元', tag: '跨校区' },
      { id: 'b_jn_4', name: '地铁接驳', from: '东门', to: '河海大学·佛城西路站', nextMinutes: 1 + (minute % 4), interval: 6, price: '免费', tag: '地铁' },
    ],
    xikanglu: [
      { id: 'b_xk_1', name: '西康路 → 江宁', from: '西康路主校门', to: '江宁校区', nextMinutes: 12 + (minute % 10), interval: 30, price: '3 元', tag: '跨校区' },
      { id: 'b_xk_2', name: '西康路 → 常州', from: '西康路主校门', to: '常州校区', nextMinutes: 55 + (minute % 15), interval: 60, price: '18 元', tag: '跨校区' },
      { id: 'b_xk_3', name: '地铁接驳', from: '西康路主校门', to: '地铁 4 号线云南路站', nextMinutes: 4 + (minute % 6), interval: 10, price: '免费', tag: '地铁' },
      { id: 'b_xk_4', name: '校区微循环', from: '主校门', to: '学生城食堂', nextMinutes: 2 + (minute % 4), interval: 7, price: '免费', tag: '校内' },
    ],
    changzhou: [
      { id: 'b_cz_1', name: '常州 → 金坛站', from: '常州校区南门', to: '沪宁沿江高铁金坛站', nextMinutes: 9 + (minute % 12), interval: 30, price: '5 元', tag: '高铁' },
      { id: 'b_cz_2', name: '常州 → 江宁', from: '常州校区南门', to: '江宁校区东门', nextMinutes: 38 + (minute % 18), interval: 60, price: '18 元', tag: '跨校区' },
      { id: 'b_cz_3', name: '常州 → 西康路', from: '常州校区南门', to: '西康路校区', nextMinutes: 50 + (minute % 20), interval: 60, price: '18 元', tag: '跨校区' },
      { id: 'b_cz_4', name: '校园摆渡车', from: '南门', to: '三食堂（54号楼）', nextMinutes: 1 + (minute % 5), interval: 8, price: '免费', tag: '校内' },
    ],
  };
  return common[campusId];
}

export function getBikeCounts(campusId: CampusId): { total: number; areas: { name: string; count: number }[] } {
  const h = hourNow();
  const areas = CAMPUS_GEO[campusId].landmarks
    .filter((l) => ['canteen', 'teaching', 'library', 'gate', 'dorm'].includes(l.category))
    .slice(0, 6)
    .map((l, i) => ({
      name: l.name,
      count: Math.max(0, Math.round(8 + hash(i + h) * 26 - (h > 11 && h < 13 ? 8 : 0))),
    }));
  return { total: areas.reduce((s, a) => s + a.count, 0), areas };
}

export interface CampusWeather {
  campusId: CampusId;
  text: string;
  temp: string;
  wind: string;
  alert: string;
  updatedAt: string;
}

/** 当前校区天气与大风提醒（本地气象模型，三校区微差异，离线可用） */
export function getCampusWeather(campusId: CampusId): CampusWeather {
  const month = new Date().getMonth() + 1;
  const hour = new Date().getHours();
  const seeds: Record<CampusId, { delta: number; text: string; wind: string }> = {
    jiangning: { delta: 1, text: '多云转晴', wind: '东北风 4-5 级' },
    xikanglu: { delta: 0, text: '晴间多云', wind: '东风 3-4 级' },
    changzhou: { delta: -1, text: '阴转小雨', wind: '偏北风 5-6 级' },
  };
  const s = seeds[campusId];
  const base = month >= 12 || month <= 2 ? 8 : month >= 6 && month <= 8 ? 30 : 20;
  const low = base - 3 + s.delta;
  const high = base + 5 + s.delta;
  const strongWind = /5-6 级/.test(s.wind) || (hour >= 6 && hour <= 9);
  return {
    campusId,
    text: s.text,
    temp: `${low}~${high}℃`,
    wind: s.wind,
    alert: strongWind ? '沿湖阵风较大，骑行与电动车注意横风' : '风力平稳，合适步行上课',
    updatedAt: new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }),
  };
}

export function crowdingForecast(level: CrowdingLevel): { time: string; value: number }[] {
  const base = level === 'busy' ? 82 : level === 'medium' ? 55 : 26;
  return [
    { time: '现在', value: base },
    { time: '+15min', value: Math.min(98, base + (level === 'free' ? 12 : 6)) },
    { time: '+30min', value: Math.max(12, base - 8) },
    { time: '+45min', value: Math.max(10, base - 18) },
  ];
}
