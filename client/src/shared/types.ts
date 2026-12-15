/** 水之子 Howave · 全站共享类型（前端本地引擎与后端 Prisma 模型保持同构） */

export type CampusId = 'jiangning' | 'xikanglu' | 'changzhou';
/** 三端角色枚举：学生 / 后勤服务（食堂 + 宿管 + 物业）/ 教师 */
export type RoleId = 'student' | 'staff' | 'teacher';
/** 会话视图角色：含未认证浏览态（不写入 User.role） */
export type SessionRole = RoleId | 'guest';

export type CrowdingLevel = 'free' | 'medium' | 'busy';
export type DishStatus = 'fresh' | 'low' | 'soldout' | 'enough';
export type DishCategory = 'meat' | 'veg' | 'staple' | 'soup';
export type PostKind = 'treehole' | 'partner' | 'lostfound' | 'club' | 'share' | 'food';
export type VisitType = '亲友步行入校' | '燃油车' | '新能源绿牌';
export type GatePassStatus = '待审批' | '已批准' | '已驳回';

/** 车辆 / 亲友入校报备（CampusRecord kind='gate_pass'，复用现有表） */
export interface GatePass {
  id: string;
  campusId: CampusId;
  visitType: VisitType;
  name: string;
  plate?: string;
  reason: string;
  date: string;
  slot: string;
  status: GatePassStatus;
  code?: string;
  note?: string;
  applicantId: string;
  applicantName: string;
  createdAt: string;
}

export type RecordKind =
  | 'resource'
  | 'career'
  | 'job_app'
  | 'timetable'
  | 'grade'
  | 'aolan_req'
  | 'carpool'
  | 'shop_order'
  | 'market_order'
  | 'errand_wallet'
  | 'welfare_redeem'
  | 'dorm_notice'
  | 'device_status'
  | 'iot_order'
  | 'study_checkin'
  | 'kaoyan_checkin'
  | 'audit_group'
  | 'gate_pass'
  | 'class_group'
  | 'mock_interview'
  | 'notification';

export interface User {
  id: string;
  name: string;
  role: RoleId;
  homeCampusId: CampusId;
  dormBuilding: string;
  studentNo: string;
  college: string;
  avatarSkin: number;
  createdAt: string;
  /** 班级职务：仅具备职务的班委可发起班级通知 / 投票 / 接龙 */
  classDuty?: '班长' | '学委' | '团支书';
}

export interface Canteen {
  id: string;
  campusId: CampusId;
  name: string;
  subtitle: string;
  crowding: CrowdingLevel;
  aiSeats: number;
  totalSeats: number;
  hotDish: string;
  image: string;
  updatedAt: string;
}

export interface DailyDish {
  id: string;
  canteenId: string;
  campusId: CampusId;
  name: string;
  category: DishCategory;
  price: number;
  status: DishStatus;
  image: string;
  publishedBy: string;
  subscribers: string[];
  heat: number;
  boostUntil?: string;
  pushedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PointLog {
  id: string;
  userId: string;
  amount: number;
  reason: string;
  kind: 'report' | 'publish' | 'stamp' | 'activity' | 'proposal' | 'welfare' | 'order' | 'system';
  refId?: string;
  campusId?: CampusId;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  title: string;
  body: string;
  kind: 'dish' | 'system' | 'welfare' | 'academic' | 'proposal' | 'dorm';
  refId?: string;
  /** 精确目标页：消息中心点击后优先跳转 */
  route?: string;
  read: boolean;
  createdAt: string;
}

export interface PostComment {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

/** 搭子广场：人数进度与满员锁定（严禁星级，仅记录已报名同学） */
export interface PartnerInfo {
  tag: string;
  need: number;
  members: string[];
  note?: string;
}

/** 失物招领：核销后永久标记，奖励发帖人浪花积分 */
export interface LostFoundInfo {
  type: '遗失' | '拾获';
  claimed: boolean;
  claimedBy?: string;
  claimedAt?: string;
  reward: number;
  contact?: string;
}

export interface CommunityPost {
  id: string;
  kind: PostKind;
  scope: 'campus' | 'all';
  campusId: CampusId;
  title: string;
  content: string;
  images: string[];
  authorId: string;
  authorName: string;
  tags: string[];
  likes: number;
  likedBy: string[];
  comments: PostComment[];
  createdAt: string;
  /** 树洞匿名马甲：不影响 authorId 归属与积分 */
  anonymous?: boolean;
  anonMask?: string;
  partner?: PartnerInfo;
  lostfound?: LostFoundInfo;
}

export interface HonorStar {
  year: string;
  title: string;
}

export interface ClubActivity {
  id: string;
  title: string;
  time: string;
  place: string;
  signups: string[];
  /** 现场打卡名单：报名 + 打卡后才解锁活动认可投票 */
  checkedIn?: string[];
}

export interface Club {
  id: string;
  name: string;
  campusId: CampusId;
  intro: string;
  tags: string[];
  /** 正向标签：年度荣誉星 / 活力新锐 / 科技先锋（严禁 1-5 星分级） */
  badge: string;
  honorStars: HonorStar[];
  members: number;
  votes: number;
  votedBy: string[];
  activity: ClubActivity;
  /** 外部联动：如河海杂志社文创沙龙 */
  partners?: string[];
}

export interface MarketMessage {
  id: string;
  author: string;
  content: string;
  offer?: number;
  createdAt: string;
}

export type ShopStoreId = 'edu_super' | 'stationery' | 'water';

export interface MarketItem {
  id: string;
  kind: 'secondhand' | 'shop';
  campusId: CampusId;
  title: string;
  price: number;
  originalPrice?: number;
  image: string;
  description: string;
  sellerId: string;
  sellerName: string;
  building: string;
  tags: string[];
  status: 'on' | 'sold' | 'off';
  createdAt: string;
  /** 二手：品类 / 成色 / 是否支持跨校区邮寄 */
  category?: string;
  condition?: string;
  canShip?: boolean;
  messages?: MarketMessage[];
  /** 校内商店：所属店铺 / 规格 / 库存 */
  storeId?: ShopStoreId;
  unit?: string;
  stock?: number;
}

export interface ErrandOrder {
  id: string;
  campusId: CampusId;
  title: string;
  detail: string;
  from: string;
  to: string;
  reward: number;
  deadlineText: string;
  publisherName: string;
  publisherId: string;
  status: 'open' | 'taken' | 'delivering' | 'done';
  takerName?: string;
  takerId?: string;
  settled?: boolean;
  createdAt: string;
}

export type ProposalStatus = 'submitted' | 'reviewing' | 'processing' | 'done';

export interface TimelineStep {
  key: string;
  label: string;
  time?: string;
  done: boolean;
}

export interface ProposalAndRepair {
  id: string;
  kind: 'repair' | 'proposal';
  campusId: CampusId;
  title: string;
  content: string;
  location: string;
  images: string[];
  status: ProposalStatus;
  supports: number;
  supporters: string[];
  deptReply: string;
  timeline: TimelineStep[];
  authorName: string;
  createdAt: string;
}

export interface PrivateAdvice {
  id: string;
  content: string;
  authorName: string;
  createdAt: string;
  adopted: boolean;
}

export interface CourseGuide {
  id: string;
  content: string;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export interface Course {
  id: string;
  name: string;
  code: string;
  teacher: string;
  college: string;
  credits: number;
  campusIds: CampusId[];
  claimed: boolean;
  assessment: { usual: number; mid: number; final: number };
  styleTags: string[];
  fitTags: string[];
  aiGuide: string;
  /** 匿名提建议：仅写入 feedbacksJson 供授课教师查看，不在公屏展示 */
  feedbacksJson: PrivateAdvice[];
  /** 中性教学风格光谱：practice = 实践占比（0-100），theory = 100 - practice */
  styleSpectrum: { theory: number; practice: number };
  /** 每周预计投入小时数 */
  weeklyHours: number;
  /** 学生提交的 AI 润色通关攻略 */
  guides: CourseGuide[];
  heat: number;
  slotText: string;
}

export interface CampusRecord {
  id: string;
  kind: RecordKind;
  campusId?: CampusId;
  userId?: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface WelfareItem {
  id: string;
  title: string;
  brand: string;
  zone: 'magazine' | 'brand' | 'utility';
  price: number;
  originalPrice: number;
  points: number;
  image: string;
  stock: number;
  description: string;
  tag: string;
  /** 兑换后的实际权益：打印券可在宿舍生活 · 云打印直接核销；皮肤解锁海宝换装 */
  effect?: 'print_coupon' | 'top_post' | 'skin';
  skinId?: number;
}

export interface TimetableSlot {
  id: string;
  name: string;
  teacher: string;
  weekday: number;
  startSlot: number;
  endSlot: number;
  weeks: string;
  location: string;
  slotType: 'course' | 'career_talk' | 'club' | 'exam';
}

export interface GradeItem {
  id: string;
  course: string;
  credit: number;
  score: number;
  term: string;
  type: string;
}

export interface CareerItem {
  id: string;
  type: 'talk' | 'job';
  title: string;
  company: string;
  time: string;
  place: string;
  campusId: CampusId;
  tags: string[];
  deadline: string;
  salary: string;
  /** 河海行业分类：水利央国企 / 电网能源 / 基建交通 / 互联网AI / 选调 */
  industry: CareerIndustry;
  seats?: number;
  joined?: boolean;
}

export type CareerIndustry = '水利央国企' | '电网能源' | '基建交通' | '互联网AI' | '选调';

/** 校友内推面经（静态展示内容，不参与积分结算） */
export interface AlumniReferral {
  id: string;
  name: string;
  company: string;
  industry: CareerIndustry;
  year: string;
  channel: string;
  tips: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  course: string;
  type: string;
  size: string;
  uploader: string;
  downloads: number;
  desc: string;
  createdAt: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  ext: string;
  sizeLabel: string;
  kind: 'image' | 'doc';
  thumbUrl?: string;
}

export interface AolanReq {
  id: string;
  type: string;
  title: string;
  status: string;
  time: string;
  note: string;
  attachments?: AttachmentItem[];
  targetUserId?: string;
  targetName?: string;
}

export interface DormBill {
  id: string;
  month: string;
  electricity: number;
  water?: number;
  total: number;
  paid: boolean;
}

export interface DormInfo {
  campusId: CampusId;
  building: string;
  room: string;
  electricity: number;
  water?: number;
  balance: number;
  bills: DormBill[];
}

/** 宿管公告：由后勤服务端发布，按校区 + 楼栋定向触达 */
export type DormNoticeType = 'water' | 'inspect' | 'safety' | 'care';

export interface DormNotice {
  recordId: string;
  campusId: CampusId;
  building: string;
  type: DormNoticeType;
  title: string;
  content: string;
  urgent: boolean;
  createdAt: string;
}

/** 自助设备：洗衣机 / 打印机 / 自动咖啡机 */
export interface DeviceStatus {
  id: string;
  campusId: CampusId;
  name: string;
  type: 'washer' | 'printer' | 'coffee';
  building: string;
  status: 'online' | 'maintain';
  updatedAt: string;
  /** 有未结束的 running 订单时，返回该订单的结束时间（实时占用态） */
  occupiedUntil?: string;
}

export interface StaffStats {
  todayPushed: number;
  pendingRepairs: number;
  onlineDevices: number;
  totalDevices: number;
}

/** IoT 订单（存 CampusRecord kind='iot_order'，离线引擎同构） */
export interface IotOrder {
  orderId: string;
  campusId: CampusId;
  deviceId: string;
  deviceType: 'washer' | 'printer' | 'coffee';
  userId: string;
  vendor: string;
  status: 'pending' | 'accepted' | 'running' | 'done' | 'canceled';
  amount: number;
  detail?: string;
  pickupCode?: string;
  endsAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  route: string;
  campusId?: CampusId;
  icon: string;
}

export interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  group: string;
  route: string;
  campusId?: CampusId;
  icon: string;
}
