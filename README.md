# git-sum-report

一个学习型练习项目：按日期范围查询自己 GitHub 账号的 commit，交给 Claude 生成一份中文 Markdown 项目活动总结，并在网页上展示。

## 1. 项目简介

`git-sum-report` 解决的问题很简单：输入一个时间段，自动帮你把这段时间在 GitHub 上做了什么整理成一份可读的总结，不用自己翻 commit 记录。

核心数据流：

```
GitHub API → 数据处理（提取/过滤/分组） → Claude API → Markdown → React 页面
```

具体来说：

1. 用户在页面上选一个开始/结束日期，点击"查询 GitHub"
2. 服务端通过 GitHub Search Commits API 拉取这段时间内、**自己拥有的仓库**里的 commit
3. 数据在服务端被过滤（只保留自己仓库的记录）、按仓库和日期分组
4. 页面先展示这份原始 commit 列表
5. 用户点击"生成 AI 总结"，把这份数据交给 Claude
6. Claude 读完 commit 记录，生成一份中文 Markdown 格式的项目活动总结
7. 页面渲染这份总结报告

详细的需求和技术方案见 [SPEC.md](./SPEC.md)（第一阶段 MVP 的开发依据）和 [TECHNICAL_PLAN.md](./TECHNICAL_PLAN.md)（技术方案讨论过程）。

## 2. 技术栈

- **Next.js**（App Router）—— 前后端一体，页面和 API 路由都在同一个项目里
- **TypeScript**
- **React**
- **Tailwind CSS**（配合 `@tailwindcss/typography` 渲染 Markdown 的排版）
- **Octokit**（`octokit` 包）—— 调用 GitHub Search Commits API
- **Vercel AI SDK**（`ai` + `@ai-sdk/anthropic`）—— 调用 Claude
- **Anthropic Claude**（`claude-sonnet-5`）—— 生成总结
- **react-markdown** —— 把 Claude 返回的 Markdown 渲染成网页内容

## 3. 环境要求

- **Node.js**（本项目开发时用的是 v24，理论上 v20+ 均可，需要原生支持 `--env-file` 参数，这也是脚本运行方式依赖的特性）
- **npm**

## 4. 安装方法

```bash
npm install
```

## 5. 环境变量配置

在项目根目录创建 `.env.local`（该文件已被 `.gitignore` 排除，不会被提交），内容如下（把占位符换成你自己的真实值）：

```bash
# GitHub Personal Access Token（classic，需要 repo scope，用来覆盖你自己的私有仓库）
GITHUB_TOKEN=your_github_personal_access_token

# 你的 GitHub 用户名，用于 Search Commits API 的 author: 条件，以及后续 owner 过滤
GITHUB_USERNAME=your_github_username

# Claude API Key
ANTHROPIC_API_KEY=your_anthropic_api_key
```

也可以参考 `.env.example` 里的模板。

## 6. 启动方法

```bash
npm run dev
```

浏览器访问：[http://localhost:3000](http://localhost:3000)

> 注意：请用 `localhost`，不要用终端里 "Network:" 那一行打印出来的局域网地址访问——Next.js 开发服务器默认会拦截来自非 localhost 来源的开发资源请求，可能导致页面加载但完全无法交互。

## 7. 使用流程

1. 打开首页，选择开始日期和结束日期
2. 点击"查询 GitHub"，等待返回结果
3. 查看按仓库、按日期分组的原始 commit 列表
4. 点击"生成 AI 总结"（有 commit 记录时才会出现这个按钮）
5. 等待 Claude 生成总结，查看渲染出来的中文 Markdown 报告

## 8. API 说明

### `POST /api/commits`

请求体：

```json
{ "start": "2026-06-01", "end": "2026-06-30" }
```

返回：按仓库/日期分组的 `CommitsResponse`（详见 [SPEC.md](./SPEC.md) 6.1/7.2）。

### `POST /api/summarize`

请求体：`/api/commits` 返回的 `CommitsResponse`（前端原样传回，不重新请求 GitHub）。

返回：

```json
{ "markdown": "..." }
```

两个接口的错误响应统一是 `{ "error": "..." }`，具体错误场景和 HTTP 状态码见 [SPEC.md](./SPEC.md) 6.3。

## 9. 当前 MVP 范围和限制

第一阶段只覆盖最小可用的场景，以下内容有意没有做：

- 单用户（只支持 `GITHUB_USERNAME` 配置的这一个账号），没有登录界面
- 用 Personal Access Token 做身份验证，没有实现 GitHub OAuth
- 没有数据库，每次查询都是实时拉取、实时生成，不做持久化
- 没有缓存，重复查询同一时间段会重新调用 GitHub 和 Claude
- 没有部署到 Vercel 或其他平台，只支持本地运行
- GitHub Search Commits API 只取第一页（最多 100 条），超出时会在响应里标记 `truncated: true`，不做真正的分页

## 10. 安全说明

- `.env.local` 已加入 `.gitignore`，不会被提交到 Git 仓库
- `GITHUB_TOKEN` 和 `ANTHROPIC_API_KEY` 只在服务端代码（`lib/github.ts`、`lib/claude.ts`、`app/api/*/route.ts`）中读取和使用，没有任何 `NEXT_PUBLIC_` 前缀的暴露，不会出现在发给浏览器的前端代码里

## 相关文档

- [SPEC.md](./SPEC.md) —— 第一阶段 MVP 的详细需求规格
- [TECHNICAL_PLAN.md](./TECHNICAL_PLAN.md) —— 技术方案讨论与选型理由
- [PLAN.md](./PLAN.md) —— 项目最初的整体方向草案
