# CHANGELOG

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
