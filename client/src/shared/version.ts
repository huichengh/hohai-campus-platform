/**
 * 水之子 · 版本与日志元信息
 * 版本号统一在此维护，构建信息与更新日志一并对外展示（我的 → 关于水之子）。
 */

export const APP_NAME = '水之子';
export const APP_EN_NAME = 'ShuiZhiZi';
export const APP_VERSION = '1.5.0';
export const APP_BUILD = '2026.12.14';
export const APP_BUILD_CHANNEL = 'stable';
export const APP_SCHEMA_VERSION = 'db-v7';
export const APP_SLOGAN = '河海不择细流，故能就其深';
export const APP_COPYRIGHT = '河海大学 · 水之子团队';

export interface VersionEntry {
  version: string;
  date: string;
  channel: 'stable' | 'beta';
  highlights: string[];
}

export const VERSION_HISTORY: VersionEntry[] = [
  {
    version: '1.5.0',
    date: '2026-12-14',
    channel: 'stable',
    highlights: [
      '广场社区升级小红书双列瀑布流：推荐 / 树洞 / 搭子 / 失物招领 / 社团活动五频道，支持 ?tab=clubs 深链',
      '树洞支持 #吐槽 #捞人 #情感 #瓜田 标签、匿名马甲切换、点赞与详情页真实评论；游客发帖拦截至登录',
      '搭子广场突出河海四宝标签与人数进度徽章（如 3/4人 · 差1人），满员自动锁定',
      '失物招领严格按校区隔离，支持图文发布与「标记已认领」核销，核销奖励发帖人 +30 浪花',
      '社团年度荣誉星按年份永久展示，取消 1-5 星分级与垫底排名，正向标签活力新锐 / 科技先锋，防重复投票',
      '集市升级三频道：二手跳蚤 / 校园跑腿 / 校内商店，支持 ?tab=shop 与 ?tab=errand 深链',
      'AI 拍照一键上架：双档 Canvas 压缩 + 示例教材 / 降噪耳机图调用 analyzeItem 自动填标题、成色、建议售价',
      '二手支持品类、纯数字楼栋自提、跨校区可寄筛选；本楼栋自提仅在常驻校区可用，详情页留言议价与模拟下单',
      '跑腿支持抢单 / 配送中 / 完成确认，赏金自动计入接单人跑腿钱包并推送站内通知',
      '校内商店教育超市 / 文具店 / 水站购物车加减，下课自提或配送至纯数字宿舍楼生成真实订单',
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-13',
    channel: 'stable',
    highlights: [
      'Leaflet 对照现实互动地图：高德 → OSM → 矢量示意三级兜底，4 图层切换与 ?layer 深链',
      '三校区文化印章升级为 1915初心 / 西康旋转楼梯 / 叠翠干饭王 / 金坛茶韵，点亮 +10 浪花',
      '宿舍生活升级：宿管公告置顶联动、洗衣机按次购买、云打印取件码、教学楼咖啡取杯码',
      '自习余位新增 AI 摄像头余座、自习打卡与校准余座 +5 浪花',
      '校巴拼车新增南京南站 / 禄口机场 / 常州校区拼车大厅，支持发单与占坑',
      '报修建言新增宿舍 IoT 快捷直达、HohaiPattern 成果墙、抱怨示例填入与 AI 润色',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-13',
    channel: 'stable',
    highlights: [
      '底部 5 Tab 重排：「我的」居中 C 位，大海蓝渐变微凸主按钮',
      '智慧干饭新增「河海不择细流」众包客流横幅与 AI 摄像头客位分析',
      '自选菜牌支持两张内置示例菜图，无相机也能体验拍照上新',
      '消息中心新增本命菜 / 宿管 / 进度分类与省时成就墙',
      '后勤工作台支持 ?tab=canteen|dorm|repair 深链直达',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-13',
    channel: 'stable',
    highlights: [
      '三校区自助设备与 IoT 硬件接口预留上线：洗衣机 / 打印机 / 自动咖啡机',
      '统一三端账号体系：海宝同学、后勤王师傅、张教授一键切换',
      'AI 六大能力接口就绪：问答、本命菜推荐、课程匹配、体验润色、建言润色、物品识别',
      '三校区种子数据补齐宿管公告与设备状态，演示开箱即用',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-13',
    channel: 'stable',
    highlights: [
      '统一「后勤服务端」：食堂 / 宿管 / 物业三岗合并为 staff 角色，全站保持极简三端体系',
      '新增 /staff-workbench 统一工作台：食堂推热、宿管公告、报修与自助设备三个子 Tab',
      '宿管公告按校区 + 纯数字楼栋定向推送，写入宿舍页置顶栏与顶栏铃铛红点',
      '报修工单支持「接单维修 → 标记已完工」，自动回推通知给报修同学',
      '洗衣机 / 打印机 / 自动咖啡机在线与维护状态由后勤端实时管理',
      '动态通行码随身份自适应：后勤端展示「河海后勤服务通行码」',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-13',
    channel: 'stable',
    highlights: [
      '首页 4 层零冗余导览 + 底部 5 Tab 全链路贯通，三校区数据强隔离',
      '三层智慧干饭闭环：拥挤度上报 / 自选菜牌状态 + 拍图上新 / 本命菜定向推送 + 浪花积分防刷',
      'Leaflet 真实地理互动地图（三级防白屏兜底）+ Live2D 风格白鹭海宝 + 三校区文化印章',
      '三赢课程百科（教师认领 / 三色考核结构 / 私密建议信箱）与社团年度荣誉星',
      '校园共创「河海金点子」四步进度 + 联名附议 + AI 建言润色',
      '宣讲会一键写入课表、福利商城宿舍楼周贡献榜、动态通行码校训防伪条',
      '流畅秒开与稳定同步、版本号与更新日志体系',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-06',
    channel: 'beta',
    highlights: [
      '五方共赢角色工作台（学生 / 后勤 / 教师）与统一认证内嵌登录',
      'AI 百事通智能接入，高峰时段自动从容降级',
      'PC 宽屏手机壳展示 + 三分钟新手体验导览',
    ],
  },
];

export interface BuildInfo {
  version: string;
  build: string;
  channel: string;
  schema: string;
  engine: string;
  runtime: string;
  startedAt: string;
}

export const BUILD_INFO: BuildInfo = {
  version: APP_VERSION,
  build: APP_BUILD,
  channel: APP_BUILD_CHANNEL,
  schema: APP_SCHEMA_VERSION,
  engine: 'React 18 · Vite · Express · Prisma/SQLite',
  runtime: typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
  startedAt: new Date().toISOString(),
};
