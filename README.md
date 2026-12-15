# 水之子（Howave）· 河海大学 AI 驱动五方共赢智慧校园平台

> 河海不择细流，故能就其深。三校区、三端身份、一套双轨引擎，开箱即用的校园数字生活样板。

## 1. 五方共赢

| 角色 | 得到什么 | 在「水之子 Howave」里的落点 |
| --- | --- | --- |
| 学生 | 省时、省钱、少踩坑 | 智慧干饭、抢座拼车、课程百科、考研校招、资料共享、宿舍 IoT、福利商城 |
| 教师 | 真实课堂反馈与课程主理权 | 认领课程、私密建议信箱（仅教师可见）、已阅采纳、AI 中性攻略 |
| 后勤 | 一线服务数字化与口碑 | 食堂推热、宿管公告定向触达、报修工单流转、自助设备在线管理 |
| 学校 | 数据驱动的治理与温度 | 校园共创提案、联名附议、成果墙、三校区文化印章 |
| 生态伙伴 | 年轻用户与校园场景 | 河海杂志社联名文创、WPS / 华住会 / 单车 / 肯德基瑞幸学生特权 |

## 2. 技术栈与目录

- `/client`：React 18 + Vite + TypeScript + Tailwind CSS，HashRouter，`base: './'`（静态托管零配置）
- `/server`：Express + Prisma + SQLite + 智谱 BigModel（openai SDK）
- 双轨引擎：`localStorage` 秒开（`szz.db`，schema db-v10）+ 后台健康探测；在线写操作静默镜像到后端，断网/断后端时核心浏览与上报仍然可用

```
client/src
  pages/        首页、干饭、自习、交通、地图、学业成长、广场、集市、福利、我的、宿舍、后勤台
  components/   Shell、TimetableView、AiDrawer、HohaiPattern、Live2DHaiBao、JudgeGuide…
  services/     dataService（唯一数据访问层）、localDb、aiClient、api、logger
  shared/       types、seedData、constants、campusGeoConfig、liveData、version
server/src
  index.ts      REST + 健康检查 + 镜像写入
  routes/       ai.ts（/api/ai/*）、iot.ts（/api/iot/*）
  services/     aiService.ts（串行队列 / 重试 / 备用模型）、iotAdapter.ts（厂商网关适配）
ai-gateway/
  worker.js     Cloudflare Workers 入口（Origin 白名单 + 每 IP 限流）
  gateway.mjs   Node 20 入口（本地 / Vercel，零依赖）
  api/gateway.mjs  Vercel Node Function 适配
  core.mjs      模型回退、串行队列与输入上限校验
```

## 3. 三端演示账号（「我的」C 位一键直登）

| 身份 | 账号 | 说明 |
| --- | --- | --- |
| 🎓 学生端 · 海宝同学 | `user_student_1` / 学号 2024010101 | 江宁 3 号楼 408，宿舍 / 课表 / 积分主视角 |
| 🛠️ 后勤服务端 · 王师傅 | `user_staff_1` / 工号 STAFF-2048 | 食堂推热、宿管公告、报修与设备维护 |
| 👨‍🏫 教师端 · 张教授 | `user_teacher_1` / 工号 T-1986 | 认领课程、教师工作台、私密建议信箱 |
| 👤 游客 | 无需账号 | 只读浏览，登录后解锁全部功能 |

内置演示密码可任意填写（仅做校内身份示意），也可点「游客先逛逛」。

## 4. 快速启动

```bash
# 根目录一次装齐（client + server）
npm run install:all

# 初始化 / 重置 SQLite 演示数据
npm run db:reset

# 前后端同时启动（client 5173，server 3001，Vite 代理 /api）
npm run dev

# 仅前端
npm run dev:client

# 生产构建（TypeScript 零报错 + /client/dist）
npm run build
```

前端可独立运行：`/client/dist` 是纯静态产物，直接托管即可（已配置 `base: './'` 与 HashRouter）。

## 5. AI 引擎与智谱 Key 配置

通道优先级，任何一层不可用都会静默降级，公开链接不出现报错：

1. 浏览器直连：在「我的 → AI 引擎设置」临时填入智谱 Key，仅保存在 `sessionStorage`，用原生 `fetch()` 直连智谱（前端永不硬编码 Key、不引入 Node SDK）
2. 独立无密网关 / 后端在线：优先 `VITE_AI_GATEWAY_URL`（仅网关域名），否则同源 `/api/ai/*`；网关与后端均为 1 并发串行队列（网关上限 12、后端上限 15）+ 超时重试 + 免费模型回退
3. 本地引擎：`localAiEngine` 读取三校区实时数据作答（问答会自动注入当前校区食堂 / 菜价 / 余座 / 校巴 / 积分快照），断网、断后端、无 Key 均可用

服务端 `.env`（参考 `server/.env.example`）：

```env
AI_BASE_URL=https://open.bigmodel.cn/api/paas/v4
AI_API_KEY=你的智谱Key
AI_TEXT_MODEL=glm-4-flash
AI_FALLBACK_TEXT_MODEL=glm-4.7-flash
AI_VISION_MODEL=glm-4v-flash
```

AI 首选响应最快的 `glm-4-flash`，文本回退链 `glm-4-flash → glm-4.7-flash → glm-z1-flash`，视觉回退链 `glm-4v-flash → glm-4.6v-flash`，全部为智谱永久免费模型。网关与后端串行队列保证高峰期不触发并发限流，排队超时后同源回退，页面不报错。

### 纯静态托管的 2 步绑定（`ai-gateway/`）

1. 将 `ai-gateway/` 部署到 Vercel（Root Directory 设为 `ai-gateway`）或 Cloudflare Workers（`wrangler deploy worker.js`），在平台环境变量配置 `AI_API_KEY` 与 `ALLOWED_ORIGINS`；
2. 在 `client/.env.production` 写入 `VITE_AI_GATEWAY_URL=https://你的网关域名`，重新 `npm run build` 并覆盖发布静态站。

模型输出会统一清洗 `<think>` 思维链与 JSON 代码围栏，识图接口支持压缩后的 Base64 图片。

## 6. IoT 硬件预留接口

- 设备目录：`IOT_DEVICE_CATALOG`（洗衣机 / 打印机 / 自动咖啡机，三校区）
- 前端离线引擎：`localDb.createIotOrder / updateIotOrder`，订单写入 `CampusRecord(kind='iot_order')`
- 后端网关：`/api/iot/devices`、`/api/iot/orders`、`/api/iot/orders/:orderId`，厂商回调统一走 `/api/iot/webhook/:vendor`
- 环境变量：`IOT_MODE=mock|vendor_http`、`WASHER_API_BASE`、`PRINTER_API_BASE`、`COFFEE_API_BASE` 及对应 Token
- 兑换的「免费打印券」可在「宿舍生活 · 云打印」下单时真实核销，订单金额自动归零
- 保卫处道闸预留：`server/src/services/iotAdapter.ts` 的 `GateAccessVendorAdapter`（`openBarrier / listGates`），配置 `GATE_API_BASE_URL`、`GATE_API_KEY` 即启用真实网关，留空自动使用 mock，前端界面不暴露任何技术细节

## 7. 关键演示路径（评委 3 分钟）

1. 首页 → AI 每日早报胶囊：一键展开早八、天气、本命菜与宣讲直达
2. 首页 → 智慧干饭：客流上报、菜牌状态、拍图上新（AI 识图）
3. 学业成长：课程百科（教师认领 / 考核结构 / 风格光谱）→ 写通关攻略（一键吐槽 → AI 去情绪润色 → +15）→ 切教师端查收私密建议
4. 考研校招：三校区宣讲日历 →「加入我的课表」→ 课表旁听频道实时呈现；岗位卡「AI模拟面」3 题生成评估卡
5. 奥蓝门户 → 入校报备 → 后勤工作台一键批准 → 学生端生成临时通行凭证
6. 广场：五频道瀑布流、搭子满员锁定、失物核销 +30、社团荣誉星
7. 我的：内嵌统一认证三端直登、AI 引擎设置、动态通行码、奥蓝状态
8. 福利商城：宿舍楼周贡献榜、杂志社文创、学生特权、打印券核销与 4 套海宝皮肤
9. 我的 → 我的班级群：班级通知 / 群聊互动 / 班级信息三个 Tab（游客与后勤不可进入，发布通知仅班导师）；消息中心与今日早报的班级群提醒同样落到 `/class-group`
10. 自习余位：番茄专注钟（25 / 45 / 5 分钟）→ 完成后自动记录 +5 浪花；「校准余座」填写真实数字后同步首页与自习页

## 8. TRAE 一键部署

本项目按静态站点（StaticWeb）交付：

```bash
npm run build            # 产出 client/dist
# 使用 TRAE deployment Skill 的 trae-deploy：
#   sites get --site-id <现有站点>
#   deployments create --site-id <site> --type static-web --execution-config <config.json> --app-tags 101,123,134,201
#   deployments wait --deployment-id <id>
```

> 在线演示站点（长期保持一致）：<https://37pms3s6i2haf6i4foa.traesite.cn>
> 每次改代码后重新 `npm run build` 并覆盖部署到同一站点，链接保持不变。

## 9. 版本

- 应用版本：`2.0.0`（构建 2026.12.16，数据 schema `db-v10`）
- 版本号与更新日志统一维护在 [version.ts](client/src/shared/version.ts) 与 [server/src/index.ts](server/src/index.ts)
- 开源许可：MIT，详见 [LICENSE](LICENSE)
