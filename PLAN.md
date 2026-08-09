# git-sum-report 项目规划

> 按需输入时间段，自动拉取 GitHub commit 记录，交给 Claude AI 生成总结文档，并在网页上展示。

## 一、产品流程

```
用户登录 GitHub → 输入时间段（起止日期）→ 拉取该时间段内的 commit
→ 清洗/分组 → 喂给 Claude → 生成总结文档 → 网页展示
```

- 触发方式是**用户主动查询**，不是定时任务：输入起止日期，点查询，等结果。
- 同一时间段可考虑缓存已生成的结果，避免重复调用 Claude API。

## 二、模块划分

| 模块 | 职责 |
|---|---|
| 认证模块 | GitHub OAuth，获取 access token，管理登录态 |
| 查询输入模块 | 前端提供时间段选择器（起始日期 + 结束日期） |
| 数据抓取模块 | 用 token + 指定时间段调 GitHub API，拉取该区间内的 commit |
| 数据处理模块 | 清洗、按仓库/日期分组，拼装成 Claude 能消化的 prompt |
| AI 生成模块 | 调 Claude API，把 commit 列表转成结构化总结文档 |
| 展示模块 | 前端渲染生成的文档；可选保留历史查询记录 |

## 三、技术栈

```
Next.js (App Router) + TypeScript      — 整体框架，前后端一体
React + Tailwind CSS + shadcn/ui       — 页面与组件（日期区间选择器、按钮、卡片等）
Octokit（@octokit/rest / @octokit/graphql） — GitHub 数据获取，官方 TS SDK
  - 优先用 GraphQL 的 contributionsCollection(from, to)，一次查询拿到区间内所有仓库的 commit 贡献
Auth.js（NextAuth v5）                  — GitHub OAuth 登录（阶段二启用）
Vercel AI SDK（ai 包）+ Anthropic provider — 调用 Claude API，原生支持流式输出
  - 前端用 useChat / useCompletion 等 hook 展示边生成边显示的效果
react-markdown + @tailwindcss/typography — 渲染 Claude 生成的 Markdown 总结
Prisma + SQLite（本地）→ Postgres（上线） — 缓存/历史记录（阶段二）
```

### 各层选型理由

1. **GitHub 数据获取**：用官方 Octokit SDK，类型完整；按时间段查询用 GraphQL `contributionsCollection(from, to)`，比逐仓库调 REST 效率高。
2. **登录认证**：Auth.js 内置 GitHub Provider，OAuth 流程/session/token 存取都是现成的。阶段一 MVP 可先跳过登录，用 `.env` 里的 Personal Access Token 跑通流程，阶段二上线多用户时再接入 Auth.js。
3. **调用 Claude**：优先用 Vercel AI SDK 而非直接用官方 SDK，因为它对 Anthropic 有原生支持，且自带流式输出的 React hook，配 Next.js 是官方推荐组合；流式输出还能规避部署到 Vercel 时 serverless 函数执行超时的问题。
4. **样式/UI**：Tailwind 打底，shadcn/ui 提供现成组件（代码直接拷入项目，非黑盒依赖），减少 UI 细节打磨时间。
5. **结果展示**：`react-markdown` + Tailwind Typography 插件渲染生成内容，排版更好看。
6. **数据存储**：阶段一无需数据库，内存/无状态即可；阶段二需要缓存或历史记录时用 Prisma，本地 SQLite、上线换 Postgres（如 Vercel Postgres / Supabase），切换成本低。
7. **部署**：Vercel 对 Next.js 最省心，配合 AI SDK 流式响应可有效避开函数超时限制；所有密钥（`ANTHROPIC_API_KEY`、GitHub OAuth client secret）只在服务端使用，不加 `NEXT_PUBLIC_` 前缀，避免泄漏到浏览器端。

## 四、分阶段路线图

### 阶段一：本地 MVP
1. 本地用 Personal Access Token 读取自己的 GitHub commit
2. 页面输入起止日期 → 按区间拉 commits（GraphQL `contributionsCollection` 或 REST + `since`/`until`）
3. 拼 prompt → 调 Claude API（流式）→ 生成 Markdown 总结
4. 本地网页展示结果，支持重新输入时间段再次生成

### 阶段二：上线
1. 接入正式 GitHub OAuth App（Auth.js，支持多用户登录）
2. 加数据库：用户信息、token（加密存储）、按时间段生成的历史记录/缓存（Prisma + Postgres）
3. 部署到 Vercel
4. 补安全项：token 加密存储、OAuth callback 校验、Claude API key 严格限制在服务端

## 五、待确认事项

- 是否只支持查看自己账号，还是要支持团队/组织维度
- 展示形式：纯文字总结 vs 带图表统计（按项目/类型分类的柱状图等）
- 阶段二具体部署目标是否就是 Vercel，或有其他偏好
