# CHANGELOG

## v2.0.0 · 2026-12-16

### 安全加固（P0）
- AI 网关来源收敛：`ai-gateway/worker.js`、`ai-gateway/gateway.mjs`、`server/src/index.ts` 移除 `*.traesite.cn` 泛域名通配，仅放行环境变量 `ALLOWED_ORIGINS`、正式站点 `https://37pms3s6i2haf6i4foa.traesite.cn` 与本地 `http://localhost` / `http://127.0.0.1`
- `/api/ai/*` 强制 `Origin` 校验（Cloudflare Worker 与 Node 网关），缺失或不在白名单直接 `403 Forbidden`，响应头统一补充 `Vary: Origin`
- `core.mjs` 输入防护对齐后端：`prompt <= 3000`、`system <= 1500`、单条历史 `content` 截断至 `1000` 字，越界抛出 `status = 400` 的参数错误
- 网关错误码分层：无效 JSON / 参数越界返回 `400`、请求体超限返回 `413`、上游故障才返回 `502`，不再一律 `502`
- 后端隐私：`/api/bootstrap` 的 `campusRecord.findMany` 补充 `where: { kind: { not: 'gate_pass' } }`；`/api/health` 移除 `logDir` 字段

### 逻辑补齐（P1）
- `handleMirror` 白名单内其余业务动作统一归档到 `prisma.campusRecord`（保留 `kind`、`campusId`、`userId`、`payload`），`carpool-*`、`gate-pass*`、`dorm-notice`、`repair-advance`、`aolan-*`、`class-*`、`study-*`、`career-join`、`job-apply`、`campus-notice` 等不再落入空 `default` 丢弃
- `GET /api/iot/devices` 的 `device_status` 查询补充 `orderBy: { createdAt: 'asc' }`，保证最新状态稳定覆盖旧状态
- `POST /api/iot/orders` 增加校验：拦截 `userId === 'guest'`、`amount` 必须为 `>= 0` 的有限数字、设备最新状态为 `maintain` 时返回 `409`
- AI 超时与取消对齐：`worker.js` 透传 `request.signal`；`core.mjs` 与 `aiService.ts` 单次模型尝试超时收敛至 `11000ms`；OpenAI SDK 调用传入 `{ signal }`，`visionAI` 补齐可选 `signal`
- `server/src/routes/ai.ts` 的 `/vision`、`/mock-interview` 对齐 `/chat`：绑定 `AbortController` 并监听 `res.on('close')` 透传 `signal`，区分 `ABORTED` 与 `QUEUE_FULL (503)`；`/vision` 限制 `prompt <= 2000`、`image <= 5_000_000`；`/mock-interview` 截断 `company / title / industry` 至 60 字、`qa` 最多 3 题且每项 500 字内，评估卡 `match` 归一为 0~100 整数、`highlight / advice` 空值回退兜底
- `aiClient.ts`：`callDirect` / `callServer` 返回实际命中的 `model` 并透传给 `askAI`；`callDirect`、`askAI` 与 `postServerAi` 的 `catch` 优先判断取消信号，主动取消时立即终止，不再重试或误降级本地回答

### 版本与门面（P2）
- `APP_VERSION` 升级至 `2.0.0`，新增 2.0.0 正式版里程碑；`VERSION_HISTORY` 历史条目清除面向师生的内部技术词汇（`CampusRecord`、`静默镜像后端`、`后端端口统一 3001`、`Course.feedbacksJson`、`analyzeItem`、`HohaiPattern`、`sessionStorage Key`、`role=dialog / aria-modal`、`?tab=...`、`/staff-workbench`、`staff 角色` 等）
- 根 / `client` / `server` / `ai-gateway` 四处 `package.json` 与 `server/src/index.ts` 的 `APP_VERSION` 统一为 `2.0.0`，`DB_SCHEMA_VERSION` 保持 `db-v10`
- `README.md` 目录树补齐 `ai-gateway/`，版本节更新为 `2.0.0`；新增标准 MIT `LICENSE` 文件

### 涉及文件
- `ai-gateway/worker.js`、`ai-gateway/gateway.mjs`、`ai-gateway/core.mjs`、`ai-gateway/package.json`
- `server/src/index.ts`、`server/src/routes/ai.ts`、`server/src/routes/iot.ts`、`server/src/services/aiService.ts`
- `client/src/services/aiClient.ts`、`client/src/shared/version.ts`
- `README.md`、`LICENSE`、`package.json`、`client/package.json`、`server/package.json`

## v1.9.3 · 2026-12-15

### 变更
- 拼车大厅放开三校区互通可见：`listCarpools` 默认不再按 `campusId` 过滤，江宁 / 西康路 / 常州发布的拼车单统一展示
- 发布卡片右上角文案改为「三校区互通可见」，出发地仍默认当前浏览校区并支持自由修改
- 列表新增「全部三校 / 江宁 / 西康路 / 常州」轻量筛选胶囊，默认「全部三校」，每条拼车单展示发起校区徽章
- 跨校区占坑、满员状态更新与发起人站内通知不受校区限制；校巴班次倒计时继续按当前浏览校区联动
- 发布成功后自动回到「全部三校」筛选，确保新拼车单立即置顶可见
- 「我的」底部版本展示同步为 `Howave v1.9.3`，不暴露数据结构、日志或调试信息
- 版本号升级至 `1.9.3`，数据结构保持不变

### 涉及文件
- `client/src/pages/Transport.tsx`
- `client/src/services/dataService.ts`
- `client/src/shared/version.ts`
- `server/src/index.ts`
- 根目录 / `client` / `server` 三处 `package.json`

## v1.9.2 · 2026-12-15

### 变更
- 拼车大厅重构为页内极简发布表单，移除二次弹窗与「按目的地聚合」大厅切换：出发地自由输入并默认带入当前浏览校区，支持一键互换出发地 / 目的地
- 目的地提供南京南站 / 禄口机场 / 西康路校区 / 常州校区 4 个快填胶囊，同时完全支持手打任意地点
- 出发时间改为 `<input type="date">` + `<input type="time">` 组合，默认当前日期与 1 小时后的整点，窄屏双列不溢出
- 新增「还缺人数」1~4 人选择与选填备注（可带行李箱 / AA 车费），校验出发地、目的地、日期时间非空且必须晚于当前时间
- 拼车单列表统一展示「出发地 → 目的地」、自定义出发日期时间、还差人数、备注与发布人；支持占坑、满员标记、已发车置灰与发布人取消发布
- 占坑成功同时通知发起人与占坑人；发布 / 占坑 / 取消均写入本地 `CampusRecord(kind='carpool')` 并镜像后端，刷新页面不丢失
- 种子拼车改为动态未来日期，兼容旧版 `route` / `time` 字段；跨校区班车与校内班车倒计时模块保持不动
- 「我的」底部版本展示精简为 `Howave v1.9.2`，不暴露数据结构、日志或调试信息
- 版本号升级至 `1.9.2`，本地数据结构保持 `db-v10`

### 涉及文件
- `client/src/pages/Transport.tsx`
- `client/src/services/dataService.ts`
- `client/src/shared/seedData.ts`
- `client/src/shared/version.ts`
- `client/src/pages/Profile.tsx`
- `server/src/index.ts`
- 根目录 / `client` / `server` 三处 `package.json`

## v1.9.1 · 2026-12-15

### 修复
- 班级群固定绑定本人所属班级校区 `user.homeCampusId`，绝不随顶栏临时浏览校区串班；`listClassNotices` 读取时不再用浏览校区覆盖原记录 `campusId`
- 班级群通知 / 群聊 / 投票 / 接龙 / 群文件全部按 `campusId` 物理隔离，江宁、西康路、常州三校区数据 100% 互不串流
- 班级群权限收敛：`/class-group` 与消息中心班级协作卡仅 `student / teacher` 可见，游客与后勤展示身份权限提示卡
- 发布班级通知仅限班导师；学生发起投票与接龙署名统一为「XX · 同学」，不再写死班长 / 班委
- 新建自定义投票票数改为 `0 + casts.length`，去掉硬编码的 2 票基准
- 待确认接龙统一按 `confirmed < need && !confirmedBy.includes(user.id)` 判定，本人确认后红点立即减 1；消息中心先算真实待确认总数再截断展示
- 全部接龙确认后仍保留班级协作快捷条（投票 / 作业转课表 / 资料入口），不再整卡消失
- 群作业三项分别错峰排入本周五 9-10 节、下周二 7-8 节、下周日 11-12 节；`TimetableView` 同日重叠节次自动并排等分宽度，绝不互相覆盖
- 云打印在线模式先 `await fetch('/api/iot/orders')` 确认设备接单成功后再落本地订单与核销打印券，接口 502 时提示「设备响应异常，未扣费也未核销打印券」
- 洗衣机 / 咖啡机检查运行中订单与倒计时，使用中拦截重复下单；打印订单 20 秒自动完单
- IoT 到点完单扫描移入 `AppProvider` 全局 5 秒定时器，离开宿舍页后仍准点完成并推送通知
- 番茄钟状态同步 `sessionStorage('szz.pomodoro')`，跨页返回无缝恢复；离开期间到点则自动补发完成记录
- 「余位提醒」持久化订阅列表并高亮，余位每 60 秒自动刷新并显示「实时更新于 HH:mm」
- 校巴删除每次刷新减 1 分钟的假 `offset`，倒计时回归真实时钟；「今天 HH:mm」已过期拼车标记「已发车」并禁止占坑，新发拼车默认取未来整点
- 校园集市多店铺结算仅清空下单成功的店铺商品，失败店铺商品保留；`searchAll` 过滤已售商品
- 二手页新增「我的二手订单」（读取 `market_order`）；跑腿订单仅在 `delivering` 状态由发布人确认完单结算赏金，接单人不可自行刷赏金
- 失物招领防自刷分：本人结案仅标记「已找回」不加分，仅其他登录同学协助核销才给发帖人 +30（每人每日限获 1 次）
- 匿名帖楼主追评显示「匿名马甲（帖主）」，绝不暴露真实姓名
- 社团详情抽屉左按钮与外层卡片三态同步（报名 → 打卡 → 已报名并打卡），右按钮仅在已打卡且未认可时可点，文案统一「活动认可」
- 首页跨校精选帖点击直达 `/square?tab=...&scope=all&post=...`，自动切「看三校」并展开对应帖子详情
- 食堂众包横幅「去上报」直接打开当前首家食堂的拥挤度上报抽屉
- `pushDish` 严格仅限 `role === 'staff'` 且校验菜品存在后再返回成功
- 发帖多图上传上限从 3 张扩容为最多 9 张（320px 压缩），`RepairProposal` 同步支持多选

### 新增
- `version.ts` 新增 `HOHAI_MOTTO_QUOTES`（7 条河海校训与水文化金句）与 `pickRandomHohaiQuote(exclude?)`
- 开屏动画、成就弹窗、首页底部、「我的」底部每次挂载随机抽取一句金句；首页与「我的」底部轻点可平滑切换下一句（通行码防伪条保持正式十六字校训）
- `AppNotification` 新增 `route?: string`，奥蓝审批 → `/aolan`、课表 / 宣讲 → `/timetable`、班级通知 → `/class-group`、资料分成 → `/academics?tab=resources`、校招投递 → `/academics?tab=career`，消息中心优先跳转精确目标页
- 群文件上传接入 `<input type="file" multiple>`（单次最多 12 份，自动提取真实文件名、扩展名与大小），下载调用 `triggerResourceDownload` 真实触发浏览器下载
- 商店与福利支持 URL 深链：`/market?tab=shop&store=...`、`/welfare?zone=...`

### 清理
- `shared/devLog.ts` 内联进 `services/logger.ts` 后删除
- 删除 `liveData.ts` 中 0 引用的 `BathhouseStatus`、`getBathhouseStatus`、`crowdingForecast`
- `Aolan.tsx` 删除「宿舍报修」死分支，办理说明替换为「奖助学金」与「盖章与报销」；`Profile.tsx`「老师与同学」改为「班级信息」；常驻公告移除「公共浴室延长开放」
- 删除 0 引用导出：`createAolanReq`、`setAiKey`、`getCanteen`、`getDish`、`listPointLogs`、`removeRecord`、`pendingGatePassCount`、`addHomeworkReminder`、`getClassVote`、`dbSizeKb`、`resetDemoData`、`compressForAi`、`compressForStore`、`listIotDevices`、`getIotOrder`、`recommendMeal`、`polishReview`、`polishProposal`、`AI_FALLBACK_MODEL`、`parseJson`、`formatClock`、`DEPT_OPTIONS`、`RankRow`、`GhostIconButton`、`ListRow`
- 删除 `index.css` 未使用的 `.card`、`.card-flat`、`.hohai-text-gradient`、`.chip`、`.section-title` 与 `.leaflet-popup-*`
- 版本号升级至 `1.9.1`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/pages/`：`ClassGroup.tsx`、`Messages.tsx`、`Profile.tsx`、`Home.tsx`、`DormLife.tsx`、`StudySeats.tsx`、`Transport.tsx`、`Market.tsx`、`Welfare.tsx`、`Square.tsx`、`Canteen.tsx`、`RepairProposal.tsx`、`Aolan.tsx`
- `client/src/components/`：`TimetableView.tsx`、`DailyBrief.tsx`、`BootSplash.tsx`、`AchievementModal.tsx`、`ui.tsx`
- `client/src/services/`：`dataService.ts`、`dailyBrief.ts`、`logger.ts`、`localDb.ts`、`aiClient.ts`
- `client/src/shared/`：`version.ts`、`seedData.ts`、`types.ts`、`constants.ts`、`utils.ts`、`liveData.ts`、`devLog.ts`（删除）
- `client/src/store/AppProvider.tsx`、`client/src/index.css`、三处 `package.json`、`server/src/index.ts`、`README.md`

## v1.9.0 · 2026-12-15

### 修复
- `BackHeader` 新增 `bottom` 插槽，广场五频道胶囊并入同一粘性头部，共用 `--app-safe-top` 与滚动隐藏逻辑，下滑整体收起、不再撞击灵动岛
- 自习余位移除底部「去互动地图占座」大按钮与辅助文案

### 新增
- 番茄钟新增「自定义」档：1~180 分钟手动输入与 ±5 调节，即时更新倒计时与总时长，完成仍打卡 +5 浪花
- 空教室「申请借用」改为完整 `Sheet` 表单（日期 / 时段 / 人数 / 事由 / 联系方式），推送教务处教室管理科与物业教室管理员，写入 `aolan_req` 并与审批台打通；奥蓝空教室借用共用同一逻辑
- 课表（独立页与学业页）新增「左搜索课程 · 右 AI 选课」：按课程名 / 教师 / 教室实时检索，一键加入旁听组队并高亮课表格；AI 选课抽屉双向联动
- `TimetableView` 新增年 / 月 / 教学周选择器（第 1~18 周、单双周、前后周切换、周日期展示），按 `weeks` 自动过滤当周排课
- 成绩单与在读证明支持在奥蓝门户预览并一键导出电子签章 PDF（`printHtmlDocument` 独立打印窗口，无需审批等待）
- 奥蓝 8 宫格升级：科研汇总、四六级官方入口、空教室借用、请假审批（推送班主任）、盖章与报销（可选推送对象）、奖助学金（自动带入 GPA 与素拓）、宿舍报修直跳
- 宿舍生活聚焦纯电费：移除水费、澡堂排队、吹风机与两张实况卡；云打印与教学楼咖啡取消取件码 / 取杯码，确认后直接取纸取杯
- 社团取消打榜与票数排序；报名 + 现场打卡后才解锁「活动认可」，素拓 +0.4 在打卡时计入
- 树洞新增自定义匿名名称（2~12 字，实时预览），`validateAnonMask` 前端与数据层双重拦截违规词与冒充官方 / 师长词汇
- AI 百事通升级真多轮对话：`glm-4-flash` 首选（回退 `glm-4.7-flash` / `glm-z1-flash`）、`max_tokens` 1200、跳过仅返回 reasoning 的空答、携带最近 10 轮上下文、抽屉新增「新对话」；网关 CORS 放开 `*.traesite.cn` 与任意端口 localhost
- 班级群 4 格协作栏仅在「群聊互动」显示，第三栏改名为「班级信息」并新增班级基本卡（全称 / 学院 / 校区 / 人数 / 班训）
- 版本号升级至 `1.9.0`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/components/`：`ui.tsx`、`TimetableView.tsx`、`CourseSearch.tsx`（新增）、`AiDrawer.tsx`
- `client/src/pages/`：`Square.tsx`、`StudySeats.tsx`、`Timetable.tsx`、`Academics.tsx`、`Grades.tsx`、`Aolan.tsx`、`DormLife.tsx`、`ClassGroup.tsx`
- `client/src/services/`：`dataService.ts`、`aiClient.ts`
- `client/src/shared/`：`types.ts`、`version.ts`、`printDoc.ts`（新增）
- `server/src/services/aiService.ts`、`server/src/routes/ai.ts`、`server/src/index.ts`
- `ai-gateway/core.mjs`、`ai-gateway/gateway.mjs`、三处 `package.json`、`client/package-lock.json`

## v1.8.0 · 2026-12-15

### 修复
- `Shell` 手机壳主容器新增 `[transform:translateZ(0)]`：在壳内建立 fixed 包含块，`<Outlet />` 页面的 `fixed` 悬浮层严格以手机壳内屏为准，PC 宽屏不再按整窗宽度错位
- 广场 `+ 发帖` 移除 `lg:right-[calc((100vw-420px)/2+22px)]` 猜测式偏移，保持 `fixed right-4 z-[950]` + 安全区偏移，任意窗口高度下完整悬浮在 58px 底栏上方 18px
- 集市结算栏去掉 `mx-auto max-w-[420px]` 改为 `w-full`，地图海宝容器由 `left-1/2 -translate-x-1/2` 改为 `fixed inset-x-0 z-[500]`，壳内横向零偏移

### 新增
- `ClassGroup` 分段栏正下方常驻 4 格协作百宝箱：📁 群文件（本班文件数）、📋 群接龙（待确认数，全部确认显示总数）、📊 群投票（投票数 / 已投状态）、📅 群作业（待安排数），任意 Tab 均可见
- 群文件抽屉双区严格隔开：🔒 班级内文件（本班 3 份种子 + 上传，0 浪花免积分下载，展示分类、上传人职务徽章与时间）与 🌐 班级外公开资料（外部公共库摘要 · 下载需 10 浪花 · 跳 `/academics?tab=resources`）
- `dataService` 新增 `listClassFiles(campusId)` / `uploadClassFile()`：只用 `CampusRecord(kind='notification', payload.scope='class_file')` 独立存储，绝不写入 `kind='resource'`；上传成功自动在群聊互动写入「XX 上传了本班文件《XXX》」
- `listClassVotes()` / `createClassVote()`：内置轻投票 + 老师班委发起的多投票，实时得票进度条、一键投票并持久化，发起后同步群聊提示；`castClassVote(optionId, voteId?)` 兼容消息中心旧调用
- `createClassRelay()`：老师 / 班委在抽屉内发起新接龙（写入 `kind='class_group'`）并同步群聊提示；接龙抽屉支持展开已确认 / 未确认同学名单
- `listClassHomework()` / `scheduleClassHomework()`：群作业汇总截止提醒，一键转入个人课表（周五第 9-10 节），幂等判定并显示「已加入课表 ✓」
- 班级通知回归正式通知流，原接龙卡、投票卡与资料外跳统一迁移到协作抽屉
- 版本号升级至 `1.8.0`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/components/Shell.tsx`
- `client/src/pages/`：`Square.tsx`、`Market.tsx`、`CampusMap.tsx`、`ClassGroup.tsx`
- `client/src/services/dataService.ts`、`client/src/shared/version.ts`
- `server/src/index.ts`、三处 `package.json`、`client/package-lock.json`

## v1.7.9 · 2026-12-15

### 修复
- `Segmented` 统一 `whitespace-nowrap`，4 项及以上收紧内边距与字号，360px 窄屏不再折成两行
- 校内商店结算栏由滚动流 `sticky` 改为底栏上方固定悬浮（`z-[950]` + 安全区偏移），商品列表补 `pb-20`
- `Live2DHaiBao` 新增 `bubbleAlign`：地图页右对齐向左延伸、我的页左对齐向右延伸，气泡不再出右屏；地图海宝容器改用安全区偏移
- 广场 `+ 发帖` 按钮提升到 `z-[950]` 并使用安全区偏移，不再被底栏遮挡

### 新增
- 自习余位新增「番茄时间」专注钟：25 / 45 分钟与 5 分钟休息三档，目标时间戳驱动倒计时与进度条，完成自动记录自习并 +5 浪花（每日上限 2 次）
- 校准余座改为弹窗填写真实余座（0 ~ 总数，支持 -20 / -5 / +5 / +20 微调），写入 `CampusRecord(kind='study_checkin', type='calibrate', available)`，自习页与首页大数字同步采用最新校准值
- `getGrowthPoints` 新增：仅累计正向获取分值为只增不减的「成长值」；`AppProvider` 暴露 `growthPoints` 并按成长值计算段位，福利页与「我的」蓝卡分开展示「可用浪花积分」与「成长值」，标注兑换不扣成长值
- 新增 `/class-group` 班级群页面：班级通知（辅导员 / 班导师 / 学委 / 班长发布、收到确认与未确认名单、作业转课表、轻投票、复习资料）、群聊互动（含身份徽章，登录后可发言并持久化）、老师与同学名录
- 「我的」新增常驻班级群入口（学生「我的班级群」、教师「所带班级群 · 发布班级通知」）；消息中心与今日早报的班级群提醒统一跳转 `/class-group`
- 教师与班委可发布班级通知（课程通知 / 班务通知 / 作业提醒，可勾选需要回复自动生成接龙），发布后置顶并推送本班同学站内通知
- 版本号升级至 `1.7.9`，删除 `client/.verify` 临时目录，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/components/ui.tsx`、`Live2DHaiBao.tsx`
- `client/src/pages/`：`Market.tsx`、`Square.tsx`、`CampusMap.tsx`、`Profile.tsx`、`StudySeats.tsx`、`Messages.tsx`、`ClassGroup.tsx`（新增）、`Home.tsx`
- `client/src/services/dataService.ts`、`dailyBrief.ts`、`aiClient.ts`、`store/AppProvider.tsx`、`App.tsx`
- `client/src/shared/version.ts`、`server/src/index.ts`、三处 `package.json`、`README.md`

## v1.7.8 · 2026-12-15

### 新增
- 接入智谱永久免费大模型（文本 + 视觉），全站 6 大 AI 场景云端化：AI 百事通、食堂拍菜识图、二手拍照估价、攻略/建言/报修润色、AI 帮选课、校招 AI 模拟面试
- `aiClient` 新增 `VITE_AI_GATEWAY_URL` 无密网关支持：配置后纯静态托管也直连 `${AI_GATEWAY}/api/ai/*`，并新增 `client/.env.example` 示例
- 新增 `buildCampusContextSnapshot()`：问答时自动注入 200 字内当前校区实时快照（食堂拥挤度与余座、热度前 3 菜名与价格、图书馆余座、下一班校巴、用户浪花与段位）
- 新增 `ai-gateway/`：零依赖 Node 网关（兼容 Vercel / Cloudflare Workers），CORS 白名单、每 IP 每分钟 20 次限流，完整实现 chat / vision / mock-interview

### 变更
- 服务端 `aiService` 文本回退链扩为 `glm-4.7-flash → glm-z1-flash → glm-4-flash`，视觉回退链扩为 `glm-4v-flash → glm-4.6v-flash`（实测 `glm-4.6v-flash` 高峰期 429，首选按最快 200 切换为 `glm-4v-flash`）
- 前端直连模式同样支持上述文本/视觉免费模型回退链，超时与异常静默回退本地实时引擎
- `.gitignore` 增加 `.env`、`server/.env`、`ai-gateway/.env`、`**/.env.local`、`**/.env.*.local`，保留 `*.env.example`
- README 补充无密网关 2 步绑定指引
- 版本号升级至 `1.7.8`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `server/src/services/aiService.ts`、`server/.env`、`server/.env.example`
- `client/src/services/aiClient.ts`、`client/.env.example`、`client/.env.production`
- `ai-gateway/`（`core.mjs`、`gateway.mjs`、`worker.js`、`api/gateway.mjs`、`vercel.json`、`README.md`）
- `client/src/shared/version.ts`、`server/src/index.ts`、三处 `package.json`、`README.md`、`.gitignore`

## v1.7.7 · 2026-12-15

### 修复
- 游客写操作拦截：`toggleLike` 返回登录提示且不改库，首页点赞引导前往「我的」；`payDormBill` 增加游客校验；`setHaiBaoSkin` 改为返回 `ActionResult`，游客不再出现「已保存」假提示
- `PassCodeModal` 用户信息行与底部信息改为本人 `homeCampusId` 常驻校区，学生才追加宿舍楼；游客隐藏学号并展示「点击前往统一认证」
- `Aolan` 蓝卡按角色显示工号 / 学号，游客右上角显示「游客预览 · 未认证」
- `Timetable` 的 `ROOM_POOL` 改为三校区映射，「加入旁听」真实调用 `joinAuditGroup` 并 `bump()`
- 首页「校园精选」在置顶优先基础上按本校区优先排序（新增 `pinnedPostIds` 复用）
- `StudySeats` 依据今日打卡 / 校准记录与已提交借用申请回显按钮状态；`Messages` 新增 `markNotificationRead`，单条已读不再清空全部未读

### 新增
- 空教室借用审批闭环：`listPendingRoomRequests` / `reviewRoomRequest`，后勤工作台「报修与设备」与学业页教师工作台均可批准 / 驳回，状态写入奥蓝申请并回推通知
- 校级 / 院级公告：`listCampusNotices` / `publishCampusNotice`，教师可发布院级通知并推送本校区学生红点；首页与奥蓝门户新增可展开公告栏，奥蓝「常用服务」补入「请假审批」及办事指南
- 班级群四件套：未确认名单胶囊、作业一键转课表、班级轻投票（持久化防重复）、群共享复习资料直达
- 宿舍生活新增「公共浴室实况 + 楼层吹风机空闲」双栏小卡（`getBathhouseStatus`）
- 版本号升级至 `1.7.7`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/pages/`：`Home.tsx`、`CampusMap.tsx`、`Aolan.tsx`、`Timetable.tsx`、`StudySeats.tsx`、`Messages.tsx`、`StaffWorkbench.tsx`、`Academics.tsx`、`DormLife.tsx`、`Profile.tsx`、`Square.tsx`
- `client/src/components/PassCodeModal.tsx`
- `client/src/services/dataService.ts`、`client/src/shared/liveData.ts`、`version.ts`
- `server/src/index.ts`、三处 `package.json`

## v1.7.6 · 2026-12-15

### 变更
- `Live2DHaiBao` 恢复全部 Live2D 级交互：呼吸浮动、双眼自然眨眼、指针视线追踪（双瞳孔与高光 ±2.6px、头部与羽冠 ±7°、身体反向微视差，rAF 节流并适配 `prefers-reduced-motion`）
- 点击海宝恢复约 450ms 双翅扇动 + 弹性轻跳 + 脸颊泛红加深，并弹出气泡（优先 `lines` 实况文案池，无则校训趣味语录），卸载清理全部定时器
- 新增受控 Props：`externalTip`（外部提示词）与 `celebrateKey`（外部欢呼序号），供地图页点亮印章时联动
- 互动地图右下角恢复海宝伴游挂件（`fixed` + `pointer-events-none` 外层、本体 `pointer-events-auto`，页面 `pb-28` 防遮挡），点击播报当前校区单车总数、图书馆余座与 AI 错峰提示、下一班校巴倒计时、9 枚地标印章进度
- 地图页支持一键切换 4 套海宝皮肤：已解锁调用 `setHaiBaoSkin` 保存并提示，未解锁提示前往福利商城兑换；与「我的」页换装实时双向同步
- 点亮任意地标印章后，海宝自动扇翅轻跳并弹出祝贺气泡（含印章名与本次浪花分值）
- `JudgeGuide` 第四步文案更新为「9 大标志性地标集章 + 海宝伴游」
- 保留干净高德官方底图、无 2.5D 沙盘与三校区 9 大标志性地标奖励体系
- 版本号升级至 `1.7.6`，未改 Prisma 11 张表与 `db-v10` 存储键

### 涉及文件
- `client/src/components/Live2DHaiBao.tsx`、`JudgeGuide.tsx`
- `client/src/pages/CampusMap.tsx`、`client/src/index.css`
- `client/src/shared/version.ts`、`server/src/index.ts`
- `package.json`、`client/package.json`、`server/package.json`

## v1.7.5 · 2026-12-15

### 变更
- 删除 `Live2DCampusMap.tsx`，互动地图移除沙盘视图、`Live2D 沙盘 / 实景地图` 切换器、右下角海宝挂件、四图层切换栏与全部自定义 `L.marker` 叠层，回归干净无遮挡的高德官方底图（OSM 二级兜底不变），同时移除「周边真实距离」列表
- 瓦片断网降级改为地图框内简洁文字提示卡，不再绘制假坐标示意图
- 地图顶部新增三校区快捷切换分段，切换时平滑飞往对应校区视野
- `campusGeoConfig` 的 `StampDef` 新增 `points` / `buildingName` / `amapQuery`，三校区地标收敛为 9 大标志性建筑（每校区 3 枚），保留 `stamp_jn`、`stamp_xk_1915`、`stamp_xk_lib`、`stamp_cz` 四个 ID 兼容已点亮记录
- 新增 5 枚印章：`stamp_xk_wentian`（闻天风骨）、`stamp_jn_gate`（佛城启航）、`stamp_jn_lib`（东湖书影）、`stamp_cz_gate`（致敬 1915）、`stamp_cz_lib`（水韵“河”图）
- `lightStamp` 按 `stamp.points` 发放浪花（+10 / +15）；「三校区行走者」成就改为集齐 9 枚、奖励 30 浪花
- 地图下方新增「三校区标志性地标奖励」：总进度条 + 已获浪花汇总 + 当前校区 / 全部三校区筛选，每卡展示建筑名、印章名、校训、奖励分值、打卡点亮按钮与「高德查看」关键词检索
- `Live2DHaiBao` 仅保留「我的 → 海宝皮肤」换装预览：移除 `compact`、全局 `pointermove` 视线追踪与扇翅轻跳，恢复轻量静态呼吸 SVG；`seedData`、`server/src/index.ts`、`JudgeGuide` 文案统一为「海宝皮肤」，评委导览第四项改为「三校区 9 大标志性地标打卡集章」
- `StudySeats` 空教室推荐改用独立校区教学楼常量，`getBikeCounts` 改为每校区固定 5 个骑行片区，均不再依赖地图 `landmarks`
- 清理 `campusGeoConfig` 冗余导出（`CATEGORY_LABEL`、`findLandmark`、`findStampLandmarks`、`allStampLandmarks`、`bikeMinutes`）与 `index.css` 沙盘动画样式
- 版本号升级至 `1.7.5`，未改 Prisma 11 张表、未改 `db-v10` 存储键

### 涉及文件
- `client/src/components/Live2DCampusMap.tsx`（删除）、`Live2DHaiBao.tsx`、`JudgeGuide.tsx`
- `client/src/pages/CampusMap.tsx`、`StudySeats.tsx`
- `client/src/shared/campusGeoConfig.ts`、`liveData.ts`、`seedData.ts`、`version.ts`、`index.css`
- `client/src/services/dataService.ts`、`server/src/index.ts`
- `package.json`、`client/package.json`、`server/package.json`

## v1.7.4 · 2026-12-14

### 变更
- 互动地图新增「Live2D 沙盘 / 实景地图」双模式切换，支持 `?view=live2d` 与 `?view=map` 深链，默认进入 Live2D 沙盘
- 新增 `Live2DCampusMap`：从 `CAMPUS_GEO` 真实经纬度归一化投影，并对相邻楼栋做 3 轮斥力排布（最小间距 ≥ 11% 画布宽），窄屏下楼名不叠字
- 三层视差沙盘：背景地形水系（0.35，江宁东湖与南门中轴 / 西康路林荫道与清凉山 / 常州长荡湖水岸与中心环岛 + 环线校巴）、2.5D 微缩建筑（0.75）、柔光流云（1.2）；支持手指拖拽与 1x ↔ 1.4x 缩放
- 按 `LandmarkCategory` 绘制 Q 版 2.5D 建筑：食堂暖橙屋顶与炊烟、教学楼海蓝坡顶与暖窗、图书馆圆顶阶梯、宿舍双层公寓 + 纯数字楼号胶囊、校门牌坊、绿茵跑道看台、文化纪念建筑
- 文化印章建筑未点亮时脚下蓝色呼吸虚线光环，已点亮时金色旋转星芒光环；`main / bikes / poi / stamps` 四图层完整联动（单车余量气泡、印章聚光、校外方向路牌胶囊直连高德导航）
- 沙盘内 `compact` 迷你海宝同步当前 `avatarSkin`，默认停驻主校门 / 图书馆旁；点击楼栋后 520ms 抛物线飞跃 + 落点水波涟漪 + 头顶导览词，并同步触发 `onPick` 弹出地标详情与点亮印章
- `Live2DHaiBao` 新增可选 `compact` 与指针视线追踪：双瞳孔 + 高光偏移 ±2.6px、头部与羽冠微倾 ±7°、身体反向微视差；点击新增 450ms 双翅扇动 + 弹性轻跳 + 脸颊泛红，卸载清理全部监听与定时器，`prefers-reduced-motion` 自动停用
- 彻底移除 `CampusMap.tsx` 旧网格版 `FallbackMap`，瓦片降级时直接渲染 Live2D 沙盘并保留温和提示条；沙盘 ↔ 实景来回切换重置 `firstFly` 并 `invalidateSize()`，秒开无灰底
- 地图外层容器保持 `relative z-0 isolate h-[396px]`，内部悬浮控件不高于 `z-[500]`，不遮挡底部导航与全局弹窗
- 版本号升级至 `1.7.4`，未新增 npm 依赖、未改 Prisma 11 张表、未改 `db-v10` 存储键

### 涉及文件
- `client/src/components/Live2DCampusMap.tsx`（新增）、`Live2DHaiBao.tsx`、`client/src/pages/CampusMap.tsx`
- `client/src/index.css`、`client/src/shared/version.ts`
- `server/src/index.ts`、`package.json`、`client/package.json`、`server/package.json`

## v1.7.3 · 2026-12-14

### 变更
- 品牌命名规范校准：中文品牌名「水之子」+ 英文品牌名「Howave」，废弃旧拼音 `ShuiZhiZi / SHUIZHIZI` 的全部展示文案
- 首页顶栏品牌区改为中英双行：主标 `水之子`（13.5px） + 副标 `HOWAVE`（7px，tracking 0.26em）
- 开机动画与 `index.html` 首屏占位同步为「水之子 + HOWAVE + 校训」，`aria-label` 更新为「水之子 Howave 正在启动」，切换零跳变
- 「我的」认证卡恢复「水之子成长 · 段位」，页底版本行改为 `水之子 Howave v1.7.3`；PC 版本胶囊与评委导览底部同步为 `水之子 Howave`
- 树洞默认匿名马甲恢复为「匿名水之子」；AI 系统提示词与离线自我介绍改为「水之子（Howave）」
- 种子数据中文文案恢复「水之子」：迎新任务、联名徽章、文创沙龙、联名马克杯、打印社；福利自营权益 `brand` 统一为 `水之子 Howave`
- 后端中文启动日志、根/子 `package.json` 描述、`README.md` 与 `PRD.md` 标题统一为「水之子（Howave）」；英文日志前缀 `[Howave/${scope}]` 与 `/api` 英文标识保持不变
- 版本号升级至 `1.7.3`，未改 Prisma 表结构、未改 `db-v10` 存储键、npm 包名 `shuizhizi` 保持不变

### 涉及文件
- `client/src/shared/version.ts`、`utils.ts`、`seedData.ts`
- `client/src/components/TopBar.tsx`、`BootSplash.tsx`、`Shell.tsx`、`JudgeGuide.tsx`、`SafeImage.tsx`
- `client/src/pages/Profile.tsx`、`client/src/services/dataService.ts`、`aiClient.ts`
- `client/index.html`、`server/src/index.ts`、`server/prisma/seed.ts`
- `package.json`、`client/package.json`、`server/package.json`、`README.md`、`PRD.md`

## v1.7.2 · 2026-12-14

### 变更
- 新增品牌开机动画 `BootSplash`：海蓝渐变底 + 72px 圆形徽章（白色 3px 描边）入场 + 两道错峰涟漪 + `Howave` 字距收拢 + `HOHAI CAMPUS` + 校训延迟上浮 + 双层 SVG 海浪无缝循环 + 底部「河海大学智慧校园」
- 播放约 1600ms 后 300ms 淡出（opacity→0、scale 1.02），结束卸载；点击任意位置或右上角「跳过」胶囊可立即淡出
- 每标签页仅播一次（`sessionStorage` 键 `howave_splash_seen`，读写 try/catch，隐私模式降级为模块级标记）；StrictMode 双调用不闪两次、不卡住
- 适配 `prefers-reduced-motion: reduce`：关闭涟漪、海浪与字距动画，只保留 300ms 静态展示与淡出
- 无障碍：容器 `role="status"`、`aria-label="Howave 正在启动"`，装饰元素 `aria-hidden`；徽章 `onError` 时隐藏图片仅保留文字
- 挂载在手机壳容器内 `absolute inset-0 z-[1150]`，低于 PC 灵动岛 `z-[1200]`，不遮挡左侧评委导览与右上版本胶囊
- `index.html` 首屏占位改为同款海蓝渐变、72px 描边徽章与白色 `Howave`，与 React 动画无缝衔接，消除白闪
- 新增 keyframes 统一以 `howave-` 前缀写入 `client/src/index.css`
- 版本号升级至 `1.7.2`，未新增依赖、未改 Prisma 与 `db-v10`、未改路由

### 涉及文件
- `client/src/components/BootSplash.tsx`（新增）、`Shell.tsx`
- `client/src/index.css`、`client/index.html`
- `client/src/shared/version.ts`、`server/src/index.ts`
- `package.json`、`client/package.json`、`server/package.json`

## v1.7.1 · 2026-12-14

### 变更
- 三校区地标坐标校准（高德 GCJ-02）：江宁、西康路、常州金坛全部宿舍楼 / 食堂 / 教学楼 / 文化场馆按真实建筑质心重排，常州校区修正数公里级老城区偏移，全部标点落在校内围栏内，不越市政马路、不落水体
- 新增地标：江宁南门（`jn_gate_south`）、江宁 3 号楼（`jn_dorm3`）、常州公共教学楼 A/B 栋（`cz_gongjiao_a/b`）、常州 5 号楼（`cz_dorm5`）；保留全部既有 `id`、`stampId`（`jn_diecuishan`、`xk_gate`、`xk_lib`、`cz_cant1`）与食堂 / 校巴名称
- 纠偏周边点位：江宁地铁 S1 佛城西路站移至佛城西路与将军大道交叉口、麦当劳至东门外商圈；金坛高铁站至真实站位
- 新增 `gcj02ToWgs84` 纯数学反算：街景底图下地图中心、`flyTo` 与全部地标 / 单车 / 周边 POI 标点自动纠偏，高德导航跳转仍使用原始坐标
- 地图初始视野与校区切换缩放由 `zoom - 1` 提升为 `zoom`（江宁 16 / 西康路 17 / 常州 16）
- 服务端 `campusGeoConfig` 三校区中心与前端拉齐，常州地标列表补入公共教学楼
- 版本号升级至 `1.7.1`，数据结构保持 `db-v10`；未新增 Prisma 表或存储字段，无临时脚本残留

### 涉及文件
- `client/src/shared/campusGeoConfig.ts`、`server/src/shared/campusGeoConfig.ts`
- `client/src/pages/CampusMap.tsx`
- `client/src/shared/version.ts`、`server/src/index.ts`
- `package.json`、`client/package.json`、`server/package.json`

## v1.7.0 · 2026-12-14

### 变更
- 消息中心：新增「班级群协作 · 收到请回复」紧凑卡片，读取 `listClassGroups(campusId)`，展示群名 / 接龙标题 / 截止时间 / `confirmed/need` 进度与未确认人数；「收到确认」真实递增并记录确认人，首页「今日早报」待确认接龙数同步减少
- 成绩查询：新增双栏进度卡「第二课堂素拓学分」（基础 2.0 + 社团活动签到 + 通关攻略实时累加，毕业要求 4.0 分）与「体质健康测试」（学年 84 分 · 良好 · 已达标）
- 报修建言：新增折叠式「24h 校园安全守护」，随浏览校区展示保卫处值班、校医院急诊与心理健康中心，支持校内短号一键拨号与互动地图查看位置
- 自习余位：空教室推荐支持「申请借用」，写入 `CampusRecord(kind='aolan_req')`，奥蓝门户「我的申请」实时可见并推送受理通知
- 宿舍生活：洗衣机新增「空机提醒」与「洗完未取 · 匿名温和提醒」，仅写入本人站内提示，不暴露他人信息；`seedData` 最新一期水电账单改为未缴，现场演示缴费扣减余额
- 广场社区：本人帖子详情新增「核销置顶卡」，核销 `welfare_redeem` 中标题含「置顶」的待核销券，写入 24 小时曝光截止时间并让该帖在频道内置顶排序
- 版本号升级至 `1.7.0`，数据结构保持 `db-v10`，未新增 Prisma 数据表

### 涉及文件
- `client/src/services/dataService.ts`（班级群确认、空教室借用、素拓统计、置顶卡、宿舍提醒）
- `client/src/pages/Messages.tsx`、`Grades.tsx`、`RepairProposal.tsx`、`StudySeats.tsx`、`DormLife.tsx`、`Square.tsx`
- `client/src/shared/seedData.ts`、`version.ts`
- `server/src/index.ts`、`package.json`、`client/package.json`、`server/package.json`

## v1.6.8 · 2026-12-14

### 变更
- 品牌升级：全站 `水之子 / ShuiZhiZi / SHUIZHIZI` 统一为 `Howave`；首页顶栏居中 `Howave` + 微字 `HOHAI CAMPUS`；`index.html` 标题与加载态改为「Howave · 河海大学智慧校园」；「我的」底部仅保留 `Howave v1.6.8`；保留「白鹭海宝」「浪花积分」「河海金点子」等玩法名
- 弹层修复：`Sheet` / `Modal` 通过 `createPortal` 挂载到 `document.body`，首页「今日早报」不再被宫格与底栏遮挡点穿
- 早报天气项跳转由 `/map` 修正为 `/campus-map`
- 课程百科：私密建议列表、「已阅采纳」、「教师认领这门课」仅在教师身份渲染
- 首页精选与全局搜索统一展示真实昵称（`displayNameOf`），精选点赞改为真实 `toggleLike` 并落库
- 绩点口径：`gpa` 保持 4.0 学分加权，新增百分制加权成绩 `Σ(score×credit)/credits`；成绩页三项指标随学期筛选联动
- 后端默认端口统一为 `3001`；README 端口与 `/api/iot/webhook/:vendor` 同步；服务端全部 async 路由补齐异常兜底
- AI 识图：无临时 Key 且在线模式时优先 `/api/ai/vision`，失败静默回退本地引擎
- 游客态拦截补齐至组件层：发布拼车、上传资料、匿名建议、宿舍充值、拼车占坑；IoT 下单仅在在线模式发起
- 宿舍打印先确认下单成功再核销打印券，打印机 / 咖啡机默认选中在线设备
- 角色匹配：`STAFF-*` → 后勤、`T-*` → 教师；工号 / 学号标签与奥蓝门户角色名随账号自适应
- 数据隔离：兑换记录、周积分、课表、成绩、奥蓝申请、模拟面试历史按当前用户过滤，游客返回空
- 校区一致性：广场失物仅本校区、拼车起点随浏览校区、集市收货地址随校区/角色重置、福利「我的楼栋」校验常驻校区
- 日期与本地时区：通行报备默认日期、GatePass 种子改用本地年月日，避免 UTC 偏移错位
- 去冗余：移除 `client/tsc-out.txt`、`client/src/services/seed.ts` 兼容层与日志内存订阅器、`BUILD_INFO` 等零引用代码；`client/tsconfig.json` 开启 `noUnusedLocals`
- 品牌蓝水印由 195KB 压至 19KB（统一 `#0E7CC9` + 保留 alpha 抗锯齿）
- 版本号升级至 `1.6.8`，数据结构保持 `db-v10`

### 涉及文件
- `client/src/components/ui.tsx`、`TopBar.tsx`、`Shell.tsx`、`JudgeGuide.tsx`、`AiDrawer.tsx`、`PassCodeModal.tsx`、`GatePassModule.tsx`、`SafeImage.tsx`
- `client/src/pages/Home.tsx`、`Academics.tsx`、`Grades.tsx`、`Profile.tsx`、`Square.tsx`、`Transport.tsx`、`Market.tsx`、`Welfare.tsx`、`Canteen.tsx`、`DormLife.tsx`、`Messages.tsx`、`Aolan.tsx`、`CampusMap.tsx`
- `client/src/services/dataService.ts`、`localDb.ts`、`aiClient.ts`、`dailyBrief.ts`、`logger.ts`
- `client/src/shared/version.ts`、`seedData.ts`、`types.ts`、`utils.ts`、`devLog.ts`、`index.css`
- `client/index.html`、`client/public/brand-watermark-blue.png`、`client/tsconfig.json`
- `server/src/index.ts`、`server/src/lib/logger.ts`、`server/src/shared/campusGeoConfig.ts`、`server/prisma/*`
- `package.json`、`client/package.json`、`server/package.json`、`README.md`、`PRD.md`

## v1.6.7 · 2026-12-14

### 变更
- 新增品牌资源：`brand-emblem.jpg`（720px 优化原图）、`brand-watermark-blue.png` / `brand-watermark-white.png`（System.Drawing 一次性去白底生成）、`brand-emblem-180.png`
- `index.html`：favicon 与 apple-touch-icon 指向圆形徽章；新增首屏 48px 圆形徽章呼吸动效加载态
- 「我的」已登录大海蓝认证卡右上暗纹替换为白色浪花水印；未登录 / 切换身份卡顶部居中 56px 实体徽章
- 动态通行码弹窗与入校临时通行凭证叠加淡蓝防伪水印；校园共创落地成果卡右下角荣誉暗纹
- PC 评委体验导览卡左上角 32px 实体徽章
- 所有水印均 `pointer-events-none select-none`，相对路径 `./` 适配 Vite `base: './'` 子路径部署
- 版本号升级至 `1.6.7`，数据结构保持 `db-v10`

### 涉及文件
- `client/public/brand-emblem.jpg`、`brand-emblem-180.png`、`brand-watermark-blue.png`、`brand-watermark-white.png`（新增）
- `client/index.html`
- `client/src/pages/Profile.tsx`、`RepairProposal.tsx`
- `client/src/components/PassCodeModal.tsx`、`GatePassModule.tsx`、`JudgeGuide.tsx`
- `client/src/shared/version.ts`
- `package.json`、`client/package.json`、`server/package.json`、`server/src/index.ts`
- `README.md`

## v1.6.6 · 2026-12-14

### 变更
- 新增 `useScrollHeaderVisible`：优先监听 `data-scroll-container` 主滚动容器，回退 `window`，`{ passive: true }` + `requestAnimationFrame` 节流
- 显隐规则：`scrollTop <= 24` 常显；下滚 `delta > 8` 且 `scrollTop > 56` 隐藏；上滚 `delta > 8` 立即显示；回弹与触底不改变状态；路由变化重置显示
- 通用二级页 `BackHeader` 增加 `transition-transform duration-200 ease-out`，以 `translate-y-0` / `-translate-y-full pointer-events-none` 切换，不改高度、不 display:none
- 首页蓝色主顶栏与 `/campus-map` 顶栏保持常驻；沉浸式 `--app-safe-top` 与底部 C 位、`pb-28` 不变
- 版本号升级至 `1.6.6`，数据结构保持 `db-v10`

### 涉及文件
- `client/src/hooks/useScrollHeaderVisible.ts`（新增）
- `client/src/components/ui.tsx`、`client/src/components/Shell.tsx`
- `client/src/shared/version.ts`
- `package.json`、`client/package.json`、`server/package.json`、`server/src/index.ts`
- `README.md`

## v1.6.5 · 2026-12-14

### 变更
- 沉浸式顶栏：移除 PC 手机壳主滚动容器 `lg:pt-9` 白色占位条，灵动岛改为 `absolute top-2.5 z-[1200] pointer-events-none` 纯悬浮层
- 新增全局 CSS 变量 `--app-safe-top`：真机为 `max(12px, env(safe-area-inset-top))`，PC（≥1024px）为 `38px`
- 首页蓝色顶栏与二级页吸顶导航均改为背景容器内部 `padding-top: calc(var(--app-safe-top) + 8px)`，渐变/浅色背景无缝铺满至最上缘
- `index.html` 主题色 `#004B97` 保持不变，与首页蓝色顶栏一体化
- 首页搜索占位精简为「搜菜牌 / 余座 / 社团 / 福利」，输入框增加右侧内边距，360px 不截断
- 版本号升级至 `1.6.5`（根 / client / server 及运行时），数据结构保持 `db-v10`

### 涉及文件
- `client/src/index.css`、`client/src/components/Shell.tsx`
- `client/src/components/TopBar.tsx`、`client/src/components/ui.tsx`
- `client/src/shared/version.ts`
- `package.json`、`client/package.json`、`server/package.json`、`server/src/index.ts`
- `README.md`

## v1.6.4 · 2026-12-14

### 变更
- 首页蓝色顶栏改为两行对称布局：第一行「校区胶囊 / 居中 水之子·SHUIZHIZI / 通知铃铛 + 刷码」，第二行「全局搜索 + ✨AI百事通暖金胶囊」
- 全站顶部安全区适配：`index.html` 保持 `viewport-fit=cover`；首页顶栏与二级页吸顶导航使用 `padding-top: max(12px, env(safe-area-inset-top))`
- PC 端 420px 手机壳：主滚动容器新增 `lg:pt-9` 顶部安全占位，吸顶导航 `lg:top-9`，灵动岛装饰不再遮挡顶栏与红点
- 版本号统一升级至 `1.6.4`：根 / client / server `package.json`、运行时版本与「我的」底部标识同步
- 未改动数据结构，保持 `db-v10`；底部「我的」C 位与 `pb-28` 留白未调整

### 涉及文件
- `client/src/components/TopBar.tsx`、`client/src/components/Shell.tsx`、`client/src/components/ui.tsx`
- `client/src/shared/version.ts`
- `package.json`、`client/package.json`、`server/package.json`、`server/src/index.ts`
- `README.md`

## v1.6.3 · 2026-12-14

### 变更
- 版本号统一升级至 `1.6.3`：根 `package.json`、`/client/package.json`、`/server/package.json` 与 server 运行时版本常量同步
- 「我的」页底部精简为单行「水之子 v1.6.3」，移除口号与辅助说明，前端不暴露 `db-vX`、构建日志或调试信息
- 本地缓存版本键统一为 `db-v10`（`localDb.ts`、`seedData.ts`、`version.ts`、server 健康接口、README），首次加载会重建一次演示数据
- 未新增/修改 Prisma 表，前后端双轨数据结构保持一致；360px 适配、早报、模拟面试、入校报备闭环均未改动

### 涉及文件
- `package.json`、`client/package.json`、`server/package.json`
- `client/src/shared/version.ts`、`client/src/services/localDb.ts`、`client/src/shared/seedData.ts`
- `client/src/pages/Profile.tsx`
- `server/src/index.ts`
- `README.md`
