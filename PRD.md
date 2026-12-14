# 水之子（ShuiZhiZi）产品需求文档

> 河海大学 AI 驱动五方共赢智慧校园平台

## 6. 工程与部署铁律

1. **目录与依赖**：`/client`（React 18 + Vite + TypeScript + Tailwind CSS，HashRouter，`base: './'`）与 `/server`（Express + Prisma + SQLite）保持独立目录，禁用 npm workspaces；根 `package.json` 通过 `npm --prefix` 编排 `install:all / dev / build / db:reset`。
2. **数据模型**：服务端采用 11 张 Prisma 表；扩展字段统一以 String 存储，前后端类型保持同构；三校区数据严格隔离，宿舍楼仅使用纯数字编号。
3. **秒开与同步**：前端采用本地缓存秒开 + 后台健康探测的双轨引擎，写操作静默同步；断网时核心浏览与上报流程仍可用。
4. **AI 通道**：前端严禁硬编码任何密钥；云端通道具备串行队列、备用模型与输出清洗三层抗限流能力，云端不可用时自动回退本地实时数据引擎。
5. **层叠上下文**：地图容器 `relative z-0 isolate`、地图悬浮层 `z-[500]`、底部 Tab `z-[1000]`、全局弹窗 `z-[1100]+`，禁止随意突破层级约定。
6. **版本管理**：版本号统一在 `client/src/shared/version.ts` 与 `server/src/index.ts` 维护，构建时间、更新日志与接口版本保持一致。
7. **前后端日志边界**：前端严禁渲染任何运行日志、调试控制台或底层技术状态文本，所有诊断日志仅限服务端终端或开发环境 F12 控制台输出。
