import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { SEED_USERS, IOT_DEVICE_SEED, DORM_NOTICE_SEED } from '../src/shared/seedData';

const prisma = new PrismaClient();

const users = SEED_USERS;

const canteens = [
  { id: 'c_jn_dcs', campusId: 'jiangning', name: '叠翠山食堂', subtitle: '三层 · 自选菜牌最早上新', crowding: 'medium', aiSeats: 186, totalSeats: 620, hotDish: '金汤肥牛' },
  { id: 'c_jn_jjs', campusId: 'jiangning', name: '将军山食堂', subtitle: '近教学区 · 午餐高峰 11:50', crowding: 'busy', aiSeats: 42, totalSeats: 480, hotDish: '石锅拌饭' },
  { id: 'c_jn_nss', campusId: 'jiangning', name: '牛首山食堂', subtitle: '清真窗口 · 营业至 22:00', crowding: 'free', aiSeats: 224, totalSeats: 360, hotDish: '牛肉拉面' },
  { id: 'c_xk_js', campusId: 'xikanglu', name: '金水餐厅', subtitle: '老校区人气 · 金水小笼', crowding: 'medium', aiSeats: 98, totalSeats: 320, hotDish: '金水小笼包' },
  { id: 'c_xk_xsc', campusId: 'xikanglu', name: '学生城食堂', subtitle: '近宿舍区 · 17:30 开餐', crowding: 'free', aiSeats: 140, totalSeats: 280, hotDish: '番茄牛腩饭' },
  { id: 'c_cz_1', campusId: 'changzhou', name: '金坛一食堂', subtitle: '含金坛茶韵美食专区', crowding: 'medium', aiSeats: 210, totalSeats: 540, hotDish: '茶韵虾仁' },
  { id: 'c_cz_2', campusId: 'changzhou', name: '金坛二食堂', subtitle: '自选称重 · 铁板窗口', crowding: 'busy', aiSeats: 60, totalSeats: 420, hotDish: '铁板豆腐' },
  { id: 'c_cz_3', campusId: 'changzhou', name: '三食堂（54号楼）', subtitle: '近景观大道 · 双选会主场', crowding: 'free', aiSeats: 168, totalSeats: 300, hotDish: '长荡湖鱼汤面' },
];

const dishes = [
  /* 与前端 client/src/shared/seedData.ts 的菜品 ID / 名称 / 价格 / 状态完全对齐 */
  { id: 'd_jn_1', canteenId: 'c_jn_dcs', campusId: 'jiangning', name: '金汤肥牛', category: 'meat', price: 16, status: 'fresh', heat: 96, subscribers: '["user_student_1"]', pushedAt: new Date() },
  { id: 'd_jn_2', canteenId: 'c_jn_dcs', campusId: 'jiangning', name: '清炒时蔬', category: 'veg', price: 5, status: 'enough', heat: 63 },
  { id: 'd_jn_3', canteenId: 'c_jn_dcs', campusId: 'jiangning', name: '番茄鸡蛋面', category: 'staple', price: 9, status: 'low', heat: 72 },
  { id: 'd_jn_4', canteenId: 'c_jn_dcs', campusId: 'jiangning', name: '紫菜蛋花汤', category: 'soup', price: 3, status: 'enough', heat: 58 },
  { id: 'd_jn_5', canteenId: 'c_jn_dcs', campusId: 'jiangning', name: '叠翠红烧肉', category: 'meat', price: 15, status: 'enough', heat: 88 },
  { id: 'd_jn_6', canteenId: 'c_jn_jjs', campusId: 'jiangning', name: '石锅拌饭', category: 'staple', price: 13, status: 'fresh', heat: 91 },
  { id: 'd_jn_7', canteenId: 'c_jn_jjs', campusId: 'jiangning', name: '香辣鸡腿', category: 'meat', price: 11, status: 'low', heat: 84 },
  { id: 'd_jn_8', canteenId: 'c_jn_jjs', campusId: 'jiangning', name: '菌菇鸡汤', category: 'soup', price: 6, status: 'enough', heat: 60 },
  { id: 'd_jn_9', canteenId: 'c_jn_nss', campusId: 'jiangning', name: '牛肉拉面', category: 'staple', price: 12, status: 'fresh', heat: 94 },
  { id: 'd_jn_10', canteenId: 'c_jn_nss', campusId: 'jiangning', name: '手抓羊肉', category: 'meat', price: 18, status: 'low', heat: 79 },
  { id: 'd_jn_11', canteenId: 'c_jn_nss', campusId: 'jiangning', name: '凉拌黄瓜', category: 'veg', price: 4, status: 'enough', heat: 60 },
  { id: 'd_jn_12', canteenId: 'c_jn_nss', campusId: 'jiangning', name: '羊肉汤', category: 'soup', price: 8, status: 'soldout', heat: 62 },
  { id: 'd_xk_1', canteenId: 'c_xk_js', campusId: 'xikanglu', name: '金水小笼包', category: 'staple', price: 10, status: 'fresh', heat: 97 },
  { id: 'd_xk_2', canteenId: 'c_xk_js', campusId: 'xikanglu', name: '盐水鸭', category: 'meat', price: 14, status: 'enough', heat: 80 },
  { id: 'd_xk_3', canteenId: 'c_xk_js', campusId: 'xikanglu', name: '鸭血粉丝汤', category: 'soup', price: 9, status: 'low', heat: 74 },
  { id: 'd_xk_4', canteenId: 'c_xk_xsc', campusId: 'xikanglu', name: '番茄牛腩饭', category: 'meat', price: 15, status: 'fresh', heat: 89 },
  { id: 'd_xk_5', canteenId: 'c_xk_xsc', campusId: 'xikanglu', name: '蒜蓉西兰花', category: 'veg', price: 6, status: 'enough', heat: 61 },
  { id: 'd_xk_6', canteenId: 'c_xk_xsc', campusId: 'xikanglu', name: '赤豆元宵', category: 'soup', price: 5, status: 'enough', heat: 58 },
  { id: 'd_cz_1', canteenId: 'c_cz_1', campusId: 'changzhou', name: '茶韵虾仁', category: 'meat', price: 17, status: 'fresh', heat: 93 },
  { id: 'd_cz_2', canteenId: 'c_cz_1', campusId: 'changzhou', name: '金坛米糕', category: 'staple', price: 4, status: 'enough', heat: 70 },
  { id: 'd_cz_3', canteenId: 'c_cz_1', campusId: 'changzhou', name: '长荡湖藕粉', category: 'soup', price: 6, status: 'enough', heat: 59 },
  { id: 'd_cz_4', canteenId: 'c_cz_2', campusId: 'changzhou', name: '铁板豆腐', category: 'veg', price: 8, status: 'fresh', heat: 90 },
  { id: 'd_cz_5', canteenId: 'c_cz_2', campusId: 'changzhou', name: '香煎鸡排', category: 'meat', price: 12, status: 'low', heat: 82 },
  { id: 'd_cz_6', canteenId: 'c_cz_2', campusId: 'changzhou', name: '杂粮饭', category: 'staple', price: 3, status: 'enough', heat: 55 },
  { id: 'd_cz_7', canteenId: 'c_cz_3', campusId: 'changzhou', name: '长荡湖鱼汤面', category: 'staple', price: 13, status: 'fresh', heat: 95 },
  { id: 'd_cz_8', canteenId: 'c_cz_3', campusId: 'changzhou', name: '清蒸白鱼', category: 'meat', price: 20, status: 'low', heat: 86 },
  { id: 'd_cz_9', canteenId: 'c_cz_3', campusId: 'changzhou', name: '时令蔬菜', category: 'veg', price: 5, status: 'enough', heat: 57 },
];

const courses = [
  { id: 'course_1', name: '水力学', code: 'HY201', teacher: '张教授', college: '水文水资源学院', credits: 4, campusIds: '["jiangning","xikanglu"]', claimed: true, assessment: '{"usual":30,"mid":20,"final":50}', styleTags: '["板书推导","案例丰富"]', fitTags: '["喜欢原理推导","想打好专业基础"]', aiGuide: '张教授重视公式推导的物理意义，建议课前预习伯努利方程，课后完成每章 3 道典型题。', heat: 96, slotText: '周一 1-2 节 · 周三 3-4 节' },
  { id: 'course_2', name: '高等数学 A（上）', code: 'MA101', teacher: '李老师', college: '理学院', credits: 5, campusIds: '["jiangning","changzhou"]', claimed: false, assessment: '{"usual":20,"mid":20,"final":60}', styleTags: '["例题密集","进度偏快"]', fitTags: '["需要大量练习","想冲高分"]', aiGuide: '知识点密度高，极限与导数建议配套基础题，期中后提前整理积分公式卡片。', heat: 88, slotText: '周二 1-2 节 · 周四 1-2 节' },
  { id: 'course_3', name: '大学物理 B', code: 'PH102', teacher: '王老师', college: '理学院', credits: 3, campusIds: '["jiangning","xikanglu","changzhou"]', claimed: true, assessment: '{"usual":30,"mid":30,"final":40}', styleTags: '["演示实验","概念先行"]', fitTags: '["喜欢直观理解","愿意做实验"]', aiGuide: '课堂用演示实验引入概念，考核偏重模型建立与量纲分析，建议整理每章核心模型。', heat: 74, slotText: '周三 5-6 节' },
  { id: 'course_4', name: '数据结构与算法', code: 'CS203', teacher: '陈老师', college: '计算机与信息学院', credits: 4, campusIds: '["jiangning","changzhou"]', claimed: true, assessment: '{"usual":40,"mid":0,"final":60}', styleTags: '["代码驱动","项目考核"]', fitTags: '["愿意写代码","想打竞赛"]', aiGuide: '项目驱动课程，平时作业占 40%，建议每周完成 3 道 OJ 题，期末项目提前两周启动。', heat: 92, slotText: '周一 7-8 节 · 周五 3-4 节' },
  { id: 'course_5', name: '工程制图', code: 'ME101', teacher: '刘老师', college: '力学与材料学院', credits: 3, campusIds: '["jiangning","changzhou"]', claimed: false, assessment: '{"usual":30,"mid":20,"final":50}', styleTags: '["动手为主","标准严格"]', fitTags: '["空间想象强","愿意练手绘"]', aiGuide: '考核重点是投影关系与标准件表达，建议准备顺手工具，错题及时找老师面批。', heat: 63, slotText: '周四 5-6 节' },
  { id: 'course_6', name: '马克思主义基本原理', code: 'MK101', teacher: '赵老师', college: '马克思主义学院', credits: 3, campusIds: '["jiangning","xikanglu","changzhou"]', claimed: true, assessment: '{"usual":40,"mid":0,"final":60}', styleTags: '["专题研讨","时政结合"]', fitTags: '["愿意表达观点","喜欢小组协作"]', aiGuide: '课堂以专题研讨为主，展示选题结合水利行业案例更容易出彩。', heat: 58, slotText: '周二 7-8 节' },
];

const timetable = [
  { id: 't1', name: '水力学', teacher: '张教授', weekday: 1, startSlot: 1, endSlot: 2, weeks: '1-16 周', location: '博学楼 201', slotType: 'course' },
  { id: 't2', name: '数据结构与算法', teacher: '陈老师', weekday: 1, startSlot: 7, endSlot: 8, weeks: '1-16 周', location: '致用楼 305', slotType: 'course' },
  { id: 't3', name: '高等数学 A（上）', teacher: '李老师', weekday: 2, startSlot: 1, endSlot: 2, weeks: '1-16 周', location: '勤学楼 102', slotType: 'course' },
  { id: 't4', name: '马克思主义基本原理', teacher: '赵老师', weekday: 2, startSlot: 7, endSlot: 8, weeks: '1-16 周', location: '博学楼 101', slotType: 'course' },
  { id: 't5', name: '水力学', teacher: '张教授', weekday: 3, startSlot: 3, endSlot: 4, weeks: '1-16 周', location: '博学楼 201', slotType: 'course' },
  { id: 't6', name: '大学物理 B', teacher: '王老师', weekday: 3, startSlot: 5, endSlot: 6, weeks: '1-16 周', location: '励学楼 208', slotType: 'course' },
];

const posts = [
  { id: 'post1', kind: 'treehole', scope: 'all', campusId: 'jiangning', title: '致高楼通宵自习攻略（亲测有效）', content: '致高楼 3 楼西侧靠窗插座最多，22:00 后基本安静，带一件薄外套。', authorName: '海宝同学', tags: '["热议","自习"]', likes: 128 },
  { id: 'post2', kind: 'treehole', scope: 'all', campusId: 'xikanglu', title: '图书馆旋转楼梯的黄昏，真的会记一辈子', content: '1986 年到现在，每一级台阶都被人走过。', authorName: '张教授', tags: '["表白墙","河海记忆"]', likes: 302 },
  { id: 'post3', kind: 'partner', scope: 'campus', campusId: 'jiangning', title: '周三下午足球约球，还差 2 人', content: '文体中心外场，5v5，水平佛系，主要图个出汗。', authorName: '阿泽', tags: '["足球约球"]', likes: 24 },
  { id: 'post4', kind: 'lostfound', scope: 'campus', campusId: 'jiangning', title: '寻物：黑色充电宝，贴有河海校徽贴纸', content: '今天 10:00 左右在博学楼 201 遗失。', authorName: '一只小海宝', tags: '["寻物"]', likes: 8 },
];

const clubs = [
  { id: 'club_1', name: '水利科创社', campusId: 'changzhou', intro: '以长荡湖为天然实验室，做真实的水质监测与水文建模。', tags: '["水利科创","竞赛"]', badge: '年度荣誉星', honorStars: '[{"year":"2024","title":"全国大学生水利创新设计大赛一等奖"},{"year":"2026","title":"校十佳社团"}]', members: 186, votes: 402, activity: '{"title":"长荡湖水质监测开放日","time":"本周六 09:00","place":"常州校区南门"}' },
  { id: 'club_2', name: '辩论队', campusId: 'jiangning', intro: '校赛常客，每周二四晚训练，欢迎零基础。', tags: '["辩论赛"]', badge: '活力新锐', honorStars: '[{"year":"2025","title":"华语辩论世界杯南京赛区八强"}]', members: 74, votes: 288, activity: '{"title":"校赛模拟辩","time":"周四 19:00","place":"博学楼 101"}' },
  { id: 'club_3', name: '河海杂志社', campusId: 'xikanglu', intro: '《河海青年》编辑团队，记录校园与人，做有温度的校刊。', tags: '["校刊","文创"]', badge: '年度荣誉星', honorStars: '[{"year":"2025","title":"江苏省高校优秀校刊"},{"year":"2026","title":"校园文化建设特别贡献奖"}]', members: 45, votes: 512, activity: '{"title":"秋季号读者见面会","time":"周五 18:30","place":"西康路图书馆报告厅"}' },
];

async function main() {
  console.log('开始写入水之子（Howave）SQLite 演示数据…');

  await prisma.pointLog.deleteMany();
  await prisma.dailyDish.deleteMany();
  await prisma.canteen.deleteMany();
  await prisma.user.deleteMany();
  await prisma.communityPost.deleteMany();
  await prisma.club.deleteMany();
  await prisma.marketItem.deleteMany();
  await prisma.errandOrder.deleteMany();
  await prisma.proposalAndRepair.deleteMany();
  await prisma.course.deleteMany();
  await prisma.campusRecord.deleteMany();

  for (const u of users) await prisma.user.create({ data: u });
  for (const c of canteens) await prisma.canteen.create({ data: c });
  for (const d of dishes) await prisma.dailyDish.create({ data: d });
  for (const c of courses) await prisma.course.create({ data: c });
  for (const p of posts) await prisma.communityPost.create({ data: p });
  for (const c of clubs) await prisma.club.create({ data: c });

  await prisma.pointLog.createMany({
    data: [
      { userId: 'user_student_1', amount: 5, reason: '上报「将军山食堂」拥挤度：爆满', kind: 'report', campusId: 'jiangning' },
      { userId: 'user_student_1', amount: 20, reason: '自选菜牌「金汤肥牛」首播上新', kind: 'publish', campusId: 'jiangning' },
      { userId: 'user_student_1', amount: 10, reason: '点亮文化印章 · 叠翠山晨曦', kind: 'stamp', campusId: 'jiangning' },
      { userId: 'user_student_1', amount: 167, reason: '开学季「水之子」迎新任务全勤', kind: 'system', campusId: 'jiangning' },
    ],
  });

  for (const [index, slot] of timetable.entries()) {
    await prisma.campusRecord.create({
      data: {
        id: `rec_t${index + 1}`,
        kind: 'timetable',
        campusId: 'jiangning',
        userId: 'user_student_1',
        payload: JSON.stringify(slot),
      },
    });
  }

  for (const device of IOT_DEVICE_SEED) {
    await prisma.campusRecord.create({
      data: {
        id: `rec_dev_${device.id}`,
        kind: 'device_status',
        campusId: device.campusId,
        userId: 'user_staff_1',
        payload: JSON.stringify({
          deviceId: device.id,
          status: device.status,
          updatedAt: new Date().toISOString(),
        }),
      },
    });
  }

  for (const notice of DORM_NOTICE_SEED) {
    await prisma.campusRecord.create({
      data: {
        id: notice.id,
        kind: 'dorm_notice',
        campusId: notice.campusId,
        userId: 'user_staff_1',
        payload: JSON.stringify({
          building: notice.building,
          type: notice.type,
          title: notice.title,
          content: notice.content,
          urgent: notice.urgent,
        }),
      },
    });
  }

  await prisma.marketItem.createMany({
    data: [
      { id: 'm1', kind: 'secondhand', campusId: 'jiangning', title: '九成新山地自行车（毕业出）', price: 260, originalPrice: 899, description: '骑了一年半，链条刚保养，送车锁。', sellerName: '毕业的学长', building: '7号楼', tags: '["出行"]' },
      { id: 'm2', kind: 'shop', campusId: 'jiangning', title: '水之子 × 河海杂志社 联名马克杯', price: 39, originalPrice: 59, description: '烫金杯身，30 分钟送达宿舍。', sellerName: '河海杂志社文创铺', building: '校内商店', tags: '["联名","文创"]' },
    ],
  });

  await prisma.errandOrder.createMany({
    data: [
      { id: 'e1', campusId: 'jiangning', title: '代取快递：菜鸟驿站 → 7号楼', detail: '两个中等包裹，取件码已发。', from: '菜鸟驿站（东门）', to: '7号楼', reward: 6, deadlineText: '今天 20:30 前', publisherName: '海宝同学' },
      { id: 'e2', campusId: 'jiangning', title: '帮带一份叠翠山二楼的金汤肥牛', detail: '在图书馆自习走不开，麻烦带一份。', from: '叠翠山食堂', to: '江宁图书馆 3 楼', reward: 5, deadlineText: '今天 12:40 前', publisherName: '图书馆常客' },
    ],
  });

  await prisma.proposalAndRepair.createMany({
    data: [
      { id: 'pr1', kind: 'proposal', campusId: 'jiangning', title: '考试周图书馆延长闭馆至 23:30', content: '考试周 22:00 闭馆后仍有大量同学在馆外背书。', location: '江宁图书馆', status: 'processing', supports: 312, deptReply: '图书馆回复：11 月 20 日起 1 楼自习区延至 23:30。', authorName: '海宝同学' },
      { id: 'pr2', kind: 'repair', campusId: 'jiangning', title: '3号楼 4 层洗手间水龙头漏水', content: '靠窗第二个水龙头持续滴水，地面有积水。', location: '江宁 3号楼 4 层', status: 'processing', supports: 12, deptReply: '维修师傅已接单，预计今日 18:00 前上门。', authorName: '海宝同学' },
    ],
  });

  const counts = {
    users: await prisma.user.count(),
    canteens: await prisma.canteen.count(),
    dishes: await prisma.dailyDish.count(),
    courses: await prisma.course.count(),
    records: await prisma.campusRecord.count(),
  };
  console.log('演示数据写入完成：', counts);
}

main()
  .catch((e) => {
    console.error('种子数据写入失败：', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
