# SPEC.md — git-sum-report 第一阶段 MVP 需求规格

> 依据：[TECHNICAL_PLAN.md](./TECHNICAL_PLAN.md)（已确认，含 owner 过滤规则、POST 验收方式、原始数据观察步骤三项修正）。
> 本文档是第一阶段 MVP 开发的唯一依据。确认后方可开始写代码。

## 1. 项目目标

学习型练习项目。用户输入一个日期区间，程序读取该用户自己 GitHub 账号名下仓库在该区间内的 commit，先展示原始 commit 列表，用户点击后再交给 Claude 生成一份中文 Markdown 项目活动总结，最终渲染在网页上。

核心学习目标：完整走一遍 **GitHub API → JSON → TypeScript 对象（数据处理）→ Claude API → Markdown → React 展示** 这条数据流，并理解每一步在做什么。

## 2. 范围

### 2.1 本阶段要做

- 单用户（开发者本人），无登录界面
- 日期区间查询（起始日期、结束日期）
- 展示指定区间内、**自己拥有的仓库**中的原始 commit 列表
- 点击生成 AI 总结，调用 Claude 生成中文 Markdown 总结
- 渲染 Markdown 总结

### 2.2 本阶段明确不做

- GitHub OAuth（用 Personal Access Token 代替）
- 多用户支持
- 数据库
- Prisma
- 缓存
- 用户注册
- 团队 / Organization 维度
- 定时任务
- Vercel 部署

## 3. 用户流程

```
打开网页
  → 输入开始日期、结束日期，点击"查询 GitHub"
  → 页面显示该区间内、自己拥有仓库中的原始 commit（按仓库分组、按日期排序）
  → 点击"生成 AI 总结"
  → 页面渲染 Claude 生成的中文 Markdown 总结报告
```

两步操作之间的数据传递：第一步查到的 commit 数据保留在前端页面 state 中，点击"生成 AI 总结"时直接把这份数据发给生成总结的接口，**不重新调用 GitHub API**。

## 4. 功能需求

### 4.1 时间范围处理

- 用户输入格式：`YYYY-MM-DD`（如 `2026-06-01`）
- 边界规则：按 **UTC 自然日** 计算，`start` 对应 `{start}T00:00:00Z`，`end` 对应 `{end}T23:59:59Z`
- 校验：`start` 必须早于或等于 `end`，否则返回校验错误（见 6.3）

### 4.2 Commit 获取与范围限定

- 数据来源：GitHub **Search Commits API**，查询条件 `author:${GITHUB_USERNAME} author-date:{start}..{end}`
- **Owner 过滤规则（关键规则）**：Search Commits API 按作者身份匹配、不区分仓库归属，会连带返回 fork、参与的组织或他人仓库中的 commit。获取结果后必须执行一次过滤：**只保留 `repository.owner.login === GITHUB_USERNAME` 的记录**，确保最终结果只包含自己拥有仓库中的 commit。
- 数据粒度：只使用 commit message，不拉取 diff / 改动文件内容
- 数量上限：Search API 单页最多 100 条。MVP 阶段只取第一页（不做分页）；若 API 返回的 `total_count` 大于已获取条数，标记 `truncated: true`，前端需提示"结果可能被截断"

### 4.3 数据处理流程（分步骤，对应开发步骤 2-4）

这是本项目的学习重点，必须按以下三个显式子步骤实现，不能合并跳过：

1. **观察原始 response**：调用 Search Commits API 后，先原样打印/输出返回的原始 JSON，确认字段结构（`items[].sha`、`items[].commit.message`、`items[].commit.author.date`、`items[].repository.full_name`、`items[].repository.owner.login`、`items[].html_url`）
2. **字段提取与标准化 + owner 过滤**：从原始 response 中提取所需字段，转换为本项目定义的 `Commit` 类型（见 7.1），并按 `repository.owner.login === GITHUB_USERNAME` 过滤
3. **分组与排序**：在过滤后的 `Commit[]` 基础上，按 `repository` 分组，组内再按日期分组、按时间升序排序

### 4.4 AI 总结生成

- 触发方式：用户点击"生成 AI 总结"按钮
- 输入：前端已持有的分组 commit 数据（见 7.2 的 `CommitsResponse`）
- 处理：服务端把 commit 数据拼装成 prompt，调用 Claude（Vercel AI SDK），**一次性等待完整结果**（非流式）
- 输出：中文 Markdown 文本，格式参考 8.2 示例
- 前端用 `react-markdown` 渲染返回的 Markdown

## 5. 环境变量

| 变量名 | 说明 | 使用位置 |
|---|---|---|
| `GITHUB_TOKEN` | GitHub Personal Access Token；需要 `repo` scope（以覆盖自己拥有的私有仓库） | 服务端，`lib/github.ts` |
| `GITHUB_USERNAME` | 目标 GitHub 账号用户名，用于构造 Search API 查询的 `author:` 条件，以及结果的 owner 过滤依据 | 服务端，`lib/github.ts` |
| `ANTHROPIC_API_KEY` | Claude API Key | 服务端，`lib/claude.ts` |

所有变量只在服务端读取，不加 `NEXT_PUBLIC_` 前缀，不出现在浏览器端代码中。

## 6. API 契约

### 6.1 `POST /api/commits`

**请求体：**
```json
{ "start": "2026-06-01", "end": "2026-06-10" }
```

**成功响应（200）：**
```json
{
  "start": "2026-06-01",
  "end": "2026-06-10",
  "totalCount": 6,
  "truncated": false,
  "repositories": [
    {
      "repository": "wangchj9726/ai_news_digest",
      "dates": [
        {
          "date": "2026-06-06",
          "commits": [
            { "sha": "...", "message": "initial ai_news_digest project", "authorDate": "2026-06-06T03:12:00Z", "url": "https://github.com/...", "repository": "wangchj9726/ai_news_digest" },
            { "sha": "...", "message": "add cron test log", "authorDate": "2026-06-06T04:01:00Z", "url": "https://github.com/...", "repository": "wangchj9726/ai_news_digest" }
          ]
        }
      ]
    }
  ]
}
```

**错误响应：** `{ "error": "描述信息" }`，配合合适的 HTTP 状态码（见 6.3）

**验证方式**：该路由是 POST，用 `curl -X POST` 或前端发起的 POST 请求验证，**不通过浏览器直接访问验证**。

### 6.2 `POST /api/summarize`

**请求体**：与 `/api/commits` 的成功响应结构相同（前端把已经拿到的数据原样传回）
```json
{
  "start": "2026-06-01",
  "end": "2026-06-10",
  "repositories": [ /* 同上 */ ]
}
```

**成功响应（200）：**
```json
{ "markdown": "# GitHub 项目活动总结\n\n查询时间：\n2026-06-01 ～ 2026-06-10\n\n..." }
```

**错误响应：** `{ "error": "描述信息" }`

**验证方式**：同样是 POST，用 `curl -X POST` 或前端发起的 POST 请求验证。

### 6.3 错误场景与状态码

| 场景 | HTTP 状态码 | 处理 |
|---|---|---|
| `start` 晚于 `end` / 日期格式非法 | 400 | 返回校验错误信息，前端提示 |
| 区间内无 commit | 200 | `repositories: []`，前端显示"该时间段无 commit 记录" |
| `GITHUB_TOKEN` 失效/权限不足 | 502 | 返回错误信息，前端提示"GitHub 认证失败" |
| GitHub API 限流 | 502 | 返回错误信息，前端提示"GitHub API 限流，请稍后再试" |
| Claude API 调用失败 | 502 | 返回错误信息，前端提示"生成总结失败，请重试" |

不需要自动重试机制，只需要把错误清晰地传达给用户。

## 7. 数据模型（TypeScript，`lib/types.ts`）

### 7.1 单条 commit

```ts
export type Commit = {
  sha: string;
  message: string;
  authorDate: string;  // ISO 时间戳，如 "2026-06-06T03:12:00Z"
  url: string;          // commit 的 html_url
  repository: string;  // full_name，如 "wangchj9726/ai_news_digest"
                        // 步骤 3 标准化时必须保留，步骤 4 按仓库分组要依赖这个字段
};
```

### 7.2 分组后的响应结构

```ts
export type DateGroup = {
  date: string;        // "YYYY-MM-DD"，取 authorDate 的 UTC 日期部分
  commits: Commit[];
};

export type RepoGroup = {
  repository: string;  // full_name，如 "wangchj9726/ai_news_digest"
  dates: DateGroup[];
};

export type CommitsResponse = {
  start: string;
  end: string;
  totalCount: number;
  truncated: boolean;
  repositories: RepoGroup[];
};
```

### 7.3 GitHub Search Commits API 原始 response 中用到的字段

（仅供第 4.3 节步骤 1"观察原始 response"时对照，实际以调用时打印结果为准）

```
{
  total_count: number,
  items: [
    {
      sha: string,
      commit: { message: string, author: { date: string } },
      html_url: string,
      repository: { full_name: string, owner: { login: string } }
    }
  ]
}
```

## 8. 示例（用于验收对照）

### 8.1 原始 commit 列表展示（对应 `/api/commits` 结果渲染）

```
GitHub Commits
--------------------------------
ai_news_digest

2026-06-06
- initial ai_news_digest project
- add cron test log
- add email test log
- conflict A changes first log
- conflict B changes first log
- resolve conflict between A and B logs
--------------------------------
```

### 8.2 最终 AI 总结报告（对应 `/api/summarize` 结果渲染）

```markdown
# GitHub 项目活动总结

查询时间：
2026-06-01 ～ 2026-06-10

## ai_news_digest

### 项目活动

本时间段主要进行了 Git 分支、日志以及冲突合并相关的开发和测试。

### Commit 记录

- 初始化 ai_news_digest 项目
- 增加 cron 测试日志
- 增加 email 测试日志
- 创建两组冲突修改
- 完成分支冲突合并

### 总结

该时间段主要完成了项目初始化，并进行了 Git 分支、commit、
冲突以及 merge 工作流的实践。
```

## 9. 模块划分

| 模块 | 对应数据流环节 | 文件位置 |
|---|---|---|
| GitHub 数据获取层 | GitHub API → 数据获取 | `lib/github.ts` |
| 数据整理层 | 数据处理（字段提取标准化 → owner 过滤 → 按仓库/日期分组排序） | `lib/github.ts` 内或独立 `lib/transform.ts` |
| API 路由层 | 承上启下，隔离 secret，前后端边界 | `app/api/commits/route.ts`、`app/api/summarize/route.ts` |
| Prompt 构造层 | 数据处理 → Claude API | `lib/prompt.ts` |
| AI 生成层 | Claude API → Markdown | `lib/claude.ts` |
| 前端展示层 | Markdown → React 网页 | `app/page.tsx`、`components/*` |

## 10. 目录结构

```
git-sum-report/
├── TECHNICAL_PLAN.md
├── SPEC.md
├── PLAN.md
├── .env.local                      # GITHUB_TOKEN / GITHUB_USERNAME / ANTHROPIC_API_KEY（gitignore）
├── .env.example
├── package.json
├── tsconfig.json
├── next.config.ts
├── tailwind.config.ts
├── app/
│   ├── layout.tsx
│   ├── page.tsx                    # 主页面：表单 + 两步流程 UI
│   ├── globals.css
│   └── api/
│       ├── commits/route.ts        # POST：拉取并返回结构化 commit
│       └── summarize/route.ts      # POST：调用 Claude，返回 Markdown
├── lib/
│   ├── github.ts                   # Octokit 封装 + 提取/过滤/分组逻辑
│   ├── claude.ts                   # Vercel AI SDK 封装
│   ├── prompt.ts                   # 构造发给 Claude 的 prompt
│   └── types.ts                    # Commit / RepoGroup / CommitsResponse 等共享类型
├── components/
│   ├── DateRangeForm.tsx
│   ├── CommitList.tsx
│   └── SummaryReport.tsx
└── README.md                       # 本地运行说明（PAT/Key/用户名怎么配）
```

## 11. 开发步骤与验收标准

| 步骤 | 内容 | 验收标准 |
|---|---|---|
| 0 | 用 `create-next-app` 初始化（TypeScript + Tailwind + App Router），配好 `.env.local`（`GITHUB_TOKEN`、`GITHUB_USERNAME`、`ANTHROPIC_API_KEY`） | `npm run dev` 能打开默认首页 |
| 1 | 静态页面骨架：日期输入框 + "查询 GitHub" 按钮（无逻辑） | 页面能看到表单，样式正常，点击无报错（暂无行为） |
| 2 | 【学习/调试步骤】写临时脚本或 API 路由，调用 Octokit 的 Search Commits API（`author:${GITHUB_USERNAME} author-date:from..to`），**不做任何字段处理，原样打印/输出返回的原始 response** | 终端能看到 GitHub 返回的未加工原始 JSON，能确认 7.3 节列出的各字段的实际结构 |
| 3 | 在 `lib/github.ts` 中编写字段提取与标准化逻辑：从原始 response 中取出所需字段，转换为 `Commit` 类型（7.1），并按 `repository.owner.login === GITHUB_USERNAME` 过滤 | 给定第 2 步拿到的原始 response，能输出过滤后的、类型化的 `Commit[]`，且只包含自己拥有仓库中的记录 |
| 4 | 在过滤后的数据基础上，按仓库分组、按日期排序，组装成 `CommitsResponse`（7.2） | 给定一批 `Commit[]`，输出结构符合 8.1 示例的分组格式 |
| 5 | 封装 `/api/commits` 路由（POST），实现 6.1 契约 | 用 `curl -X POST` 或前端发起的 POST 请求验证，能拿到符合 6.1 的 JSON（不通过浏览器直接访问验证） |
| 6 | 前端接入：`DateRangeForm` 提交调用 `/api/commits`，用 `CommitList` 渲染原始 commit 列表 | 输入真实日期区间点查询，页面按 8.1 格式正确显示 commit 列表 |
| 7 | 写 `lib/prompt.ts` + `lib/claude.ts`：用 Vercel AI SDK 调 Claude，输入 `CommitsResponse`、一次性输出 Markdown（先脱离前端单独测试） | 给定一份 `CommitsResponse` JSON，能拿到格式基本符合 8.2 示例的 Markdown 文本 |
| 8 | 封装 `/api/summarize` 路由（POST），实现 6.2 契约 | 用 `curl -X POST` 或前端发起的 POST 请求，传入 `CommitsResponse` JSON，能拿到 Markdown 字符串响应（不通过浏览器直接访问验证） |
| 9 | 前端加"生成 AI 总结"按钮：调用 `/api/summarize`，用 `SummaryReport`（内部用 `react-markdown`）渲染结果 | 点击按钮后页面下方出现渲染好的总结报告，格式接近 8.2 示例 |
| 10 | 补错误处理：按 6.3 节场景逐一实现前端提示 | 故意制造每种错误场景（非法日期、无 commit、断网等），页面有对应的合理提示而非崩溃或白屏 |
| 11 | 整理 README（`GITHUB_TOKEN`/`GITHUB_USERNAME`/`ANTHROPIC_API_KEY` 配置说明、启动方式） | 照着 README 从零能跑起来 |

## 12. 非目标（复述，避免范围蔓延）

- 不做 GitHub OAuth、不做多用户
- 不接数据库、不用 Prisma、不做缓存
- 不做用户注册、不支持团队/Organization 维度
- 不做定时任务、不做 Vercel 部署
- 不拉取 commit diff / 改动文件内容
- 不做真正的分页（超过单页上限直接标记 `truncated`）
- 不做 Claude 流式输出
