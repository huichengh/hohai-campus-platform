# 水之子 Howave · 无密 AI 网关

零依赖免费网关，代理智谱免费文本 / 视觉模型，供纯静态前端调用。密钥只保存在服务端环境变量 `AI_API_KEY`。

## 本地运行

```bash
cd ai-gateway
cp .env.example .env   # 填入 AI_API_KEY
node gateway.mjs       # 默认 http://localhost:8000
```

## 两步接入前端

1. 部署本目录（Vercel：导入仓库根目录并设置 Root Directory 为 `ai-gateway`；Cloudflare：`wrangler deploy worker.js`），在平台环境变量中配置 `AI_API_KEY`、`ALLOWED_ORIGINS=https://37pms3s6i2haf6i4foa.traesite.cn`。
2. 在 `client/.env.production` 写入 `VITE_AI_GATEWAY_URL=https://你的网关域名`，重新执行根目录 `npm run build` 并发布静态站即可，全站 6 大 AI 场景自动走云端免费模型。

## 路由

- `POST /api/ai/chat`：`{ prompt, system?, history? }` → `{ text, model }`（history 支持最近 10 轮多轮上下文）
- `POST /api/ai/vision`：`{ prompt, image }` → `{ text, model }`
- `POST /api/ai/mock-interview`：`{ action: 'questions' | 'evaluate', ... }`
- `GET /healthz`：健康检查

内置每 IP 每分钟 20 次限流、Origin 白名单（仅放行 `ALLOWED_ORIGINS`、正式站点与任意端口 `localhost` / `127.0.0.1`；`/api/ai/*` 缺失或非法 Origin 直接 `403` 并返回 `Vary: Origin`）、文本 `glm-4-flash → glm-4.7-flash → glm-z1-flash` 与视觉 `glm-4v-flash → glm-4.6v-flash` 免费模型降级。
