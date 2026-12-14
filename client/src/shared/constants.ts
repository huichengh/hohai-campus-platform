import type { CampusId, CrowdingLevel, DishCategory, DishStatus, DormNoticeType, RoleId, SessionRole } from './types';

export const MAX_DAILY_POINTS = 50;
export const REPORT_COOLDOWN_MIN = 30;

export const QUICK_SEARCHES = ['今日自选菜', '图书馆余座', '河海杂志社联名', '跨校区校巴'];

export interface HomeGridItem {
  key: string;
  label: string;
  desc: string;
  route: string;
  icon: string;
  tone: string;
}

/** 首页 12 宫格 · 零空壳 */
export const HOME_GRID: HomeGridItem[] = [
  { key: 'canteen', label: '食堂自选', desc: '今日菜牌', route: '/canteen/self-select', icon: 'utensils', tone: '#004B97' },
  { key: 'seats', label: '自习余位', desc: 'AI 预测', route: '/study-seats', icon: 'armchair', tone: '#0B84C0' },
  { key: 'transport', label: '校巴拼车', desc: '实时倒计时', route: '/transport', icon: 'bus', tone: '#00A6D6' },
  { key: 'map', label: '互动地图', desc: '三校区', route: '/campus-map', icon: 'map', tone: '#086F8F' },
  { key: 'timetable', label: '课表旁听', desc: '空教室', route: '/timetable', icon: 'calendar', tone: '#335E8C' },
  { key: 'grades', label: '成绩查询', desc: '学分绩点', route: '/grades', icon: 'graduation', tone: '#004B97' },
  { key: 'aolan', label: '奥蓝门户', desc: '一站式', route: '/aolan', icon: 'layout', tone: '#2B6CB0' },
  { key: 'career', label: '考研校招', desc: '宣讲会', route: '/academics?tab=career', icon: 'briefcase', tone: '#0A6CA8' },
  { key: 'shop', label: '校内商店', desc: '30 分钟达', route: '/market?tab=shop', icon: 'store', tone: '#C8A24A' },
  { key: 'repair', label: '报修建言', desc: '金点子', route: '/repair-proposal', icon: 'wrench', tone: '#00A6D6' },
  { key: 'clubs', label: '社团活动', desc: '荣誉星', route: '/square?tab=clubs', icon: 'sparkles', tone: '#7A5AF8' },
  { key: 'welfare', label: '优惠福利', desc: '浪花兑换', route: '/welfare', icon: 'gift', tone: '#F43F5E' },
];

export const ROLE_META: Record<
  SessionRole,
  { label: string; persona: string; sub: string; avatar: string; emoji: string; desc: string; color: string }
> = {
  student: {
    label: '学生端',
    persona: '海宝同学',
    sub: '水利水电学院 · 2024 级',
    avatar: '学',
    emoji: '🎓',
    desc: '点餐 · 抢座 · 拼车 · 攒浪花',
    color: '#004B97',
  },
  staff: {
    label: '后勤服务端',
    persona: '后勤王师傅',
    sub: '食堂 / 宿管 / 物业',
    avatar: '勤',
    emoji: '🛠️',
    desc: '推热菜 · 宿管公告 · 报修工单',
    color: '#F59E0B',
  },
  teacher: {
    label: '教师端',
    persona: '张教授',
    sub: '水文水资源学院 · 教授',
    avatar: '师',
    emoji: '👨‍🏫',
    desc: '认领课程 · 查收私密建议',
    color: '#0A6CA8',
  },
  guest: {
    label: '游客',
    persona: '访客',
    sub: '未认证 · 仅供浏览',
    avatar: '游',
    emoji: '👤',
    desc: '浏览公开内容，登录解锁全部',
    color: '#7B8FA3',
  },
};

/** 三端一键直登顺序（游客仅作退出登录态） */
export const LOGIN_ROLES: RoleId[] = ['student', 'staff', 'teacher'];

export const DORM_NOTICE_META: Record<
  DormNoticeType,
  { label: string; color: string; bg: string }
> = {
  water: { label: '停水停电', color: '#B45309', bg: '#FFF7ED' },
  inspect: { label: '卫生查寝', color: '#0A6CA8', bg: '#EAF3FB' },
  safety: { label: '安全防诈', color: '#BE123C', bg: '#FFF1F2' },
  care: { label: '暖心提醒', color: '#0E9F6E', bg: '#ECFDF5' },
};

export const DEVICE_META: Record<'washer' | 'printer' | 'coffee', { label: string; emoji: string }> = {
  washer: { label: '洗衣机', emoji: '🧺' },
  printer: { label: '打印机', emoji: '🖨️' },
  coffee: { label: '自动咖啡机', emoji: '☕' },
};

export const CROWDING_META: Record<
  CrowdingLevel,
  { label: string; color: string; bg: string; dot: string; tip: string }
> = {
  free: { label: '畅通', color: '#0E9F6E', bg: '#ECFDF5', dot: '#10B981', tip: '现在去基本不用排队' },
  medium: { label: '适中', color: '#B45309', bg: '#FFFBEB', dot: '#F59E0B', tip: '排队约 5-8 分钟' },
  busy: { label: '爆满', color: '#BE123C', bg: '#FFF1F2', dot: '#F43F5E', tip: '建议错峰或换食堂' },
};

export const DISH_STATUS_META: Record<DishStatus, { label: string; color: string; bg: string }> = {
  fresh: { label: '刚出锅', color: '#B45309', bg: '#FFF7ED' },
  low: { label: '余量告急', color: '#BE123C', bg: '#FFF1F2' },
  soldout: { label: '已售罄', color: '#64748B', bg: '#F1F5F9' },
  enough: { label: '供应充足', color: '#0E9F6E', bg: '#ECFDF5' },
};

export const DISH_CATEGORY_LABEL: Record<DishCategory, string> = {
  meat: '荤菜',
  veg: '素菜',
  staple: '主食',
  soup: '汤品',
};

export const WELFARE_ZONES = [
  { key: 'magazine', label: '河海杂志社联名', desc: '校刊文创 · 校园记忆' },
  { key: 'brand', label: '大牌特权', desc: 'WPS × 华住会' },
  { key: 'utility', label: '校园实用', desc: '打印 / 置顶 / 海宝皮肤' },
] as const;

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

export const SLOT_TIMES = [
  '08:00',
  '08:55',
  '10:10',
  '11:05',
  '14:00',
  '14:55',
  '16:10',
  '17:05',
  '18:30',
  '19:25',
  '20:20',
  '21:15',
];

export const CAMPUS_TABS: { id: CampusId; label: string; short: string }[] = [
  { id: 'jiangning', label: '江宁校区', short: '江宁' },
  { id: 'xikanglu', label: '西康路校区', short: '西康路' },
  { id: 'changzhou', label: '常州校区', short: '常州' },
];

export const HAIBAO_SKINS = [
  { id: 0, name: '浪花白', body: '#FFFFFF', accent: '#004B97', beak: '#F59E0B' },
  { id: 1, name: '1915纪念蓝披风', body: '#DCEEFB', accent: '#004B97', beak: '#F59E0B' },
  { id: 2, name: '河海足球战袍', body: '#E8F1FB', accent: '#0A6CA8', beak: '#F59E0B' },
  { id: 3, name: '江宁防风衣', body: '#EEF6EC', accent: '#0E9F6E', beak: '#D97706' },
  { id: 4, name: '毕业季学士服', body: '#F4F0FF', accent: '#5B21B6', beak: '#C8A24A' },
];

/** 河海行业筛选（考研校招频道） */
export const CAREER_INDUSTRIES = ['水利央国企', '电网能源', '基建交通', '互联网AI', '选调'] as const;

export const DEPT_OPTIONS = ['后勤保障处', '图书馆', '教务处', '信息化建设管理处', '体育部', '校团委'];

export const TREEHOLE_TAGS = ['#吐槽', '#捞人', '#情感', '#瓜田'];
export const PARTNER_TAGS = ['足球约球', '辩论观赛', '健美操打卡', '水利科创', '自习干饭'];

/** 树洞匿名马甲：切换马甲只影响展示名，不改变积分归属 */
export const ANON_MASKS = ['匿名白鹭', '匿名水滴', '匿名水獭', '匿名浪花', '匿名萤火'];

export const MARKET_CATEGORIES = ['教材书籍', '数码电子', '生活用品', '运动户外', '代步出行', '文创收藏'];

export const ITEM_CONDITIONS = ['全新', '九五新', '九成新', '八成新', '七成新'];

/** 校内商店三店：教育超市 / 文具店 / 水站 */
export const SHOP_STORES = [
  { id: 'edu_super', name: '教育超市', desc: '零食日用 · 下楼即取', color: '#004B97', bg: '#EAF3FB' },
  { id: 'stationery', name: '文具店', desc: '笔纸本册 · 打印装订', color: '#5B21B6', bg: '#F5F3FF' },
  { id: 'water', name: '水站', desc: '桶装水 · 宿舍配送', color: '#0E9F6E', bg: '#ECFDF5' },
] as const;

