# TECHNICAL_PLAN.md — git-sum-report 技术方案（第一阶段 MVP）

> 状态：方案已确认（含 owner 过滤规则、POST 验收方式、原始数据观察步骤三项修正），据此已创建 SPEC.md，作为第一阶段 MVP 的需求依据。

## 0. 项目定位

`git-sum-report` 是一个**学习型练习项目**。目的不仅是把程序做出来，更重要的是完整理解并亲手实现这条数据流：

```
GitHub API → 数据获取 → 数据处理 → Claude API → Markdown → React 网页展示
```

第一阶段只服务于开发者自己一个 GitHub 账号，不考虑多用户、不接数据库、不上线部署。

---

## 一、需求理解（工作流程复述）

```
[浏览器] 用户输入起始/结束日期，点击"查询 GitHub"
   ↓ POST /api/commits { start, end }
[服务端] 用 GITHUB_TOKEN（Personal Access Token）+ Octokit，
         通过 GitHub Search Commits API 按时间范围搜索该账号作者身份的 commit
   ↓ 按 repository.owner.login === GITHUB_USERNAME 过滤，
     只保留自己拥有仓库中的 commit，再按仓库分组、按日期排序，整理成结构化 JSON
[浏览器] 渲染原始 commit 列表（仓库 → 日期 → message 列表），
         同时把这份数据保存在页面 state 里，出现"生成 AI 总结"按钮
   ↓ 用户点击按钮，把 state 里已经拿到的 commit 数据 POST 给 /api/summarize
     （不重新调用 GitHub API，避免重复拉取）
[服务端] 把结构化 commit 数据拼成 prompt，用 Vercel AI SDK 调用 Claude
         （服务端持有 ANTHROPIC_API_KEY，一次性等待完整结果，不使用流式输出）
   ↓ 返回完整 Markdown 文本
[浏览器] 用 react-markdown 把返回内容渲染成最终的中文项目活动总结报告
```

一句话概括：**一次查询 = 一次 GitHub 调用 + 一次 Claude 调用**，两次调用之间的数据完全在前端手里传递，不落库、不缓存。

---

## 二、需求评审：识别出的技术问题与遗漏点

在动手写 SPEC 前梳理出以下问题，均已讨论并给出结论（详见第七节）：

1. **"我自己的账号"的 commit 范围未定义** —— 是否只算自己拥有的仓库，还是也包含 fork / 参与的组织与他人仓库。→ 已确认：只统计自己拥有的仓库，实现上通过对 Search Commits API 结果按 `repository.owner.login === GITHUB_USERNAME` 过滤来保证（见下条）。
2. **拉取方案未定** —— GitHub Search Commits API（一次调用、跨仓库，但只索引默认分支、有索引延迟）vs 逐仓库遍历 REST（更精确、调用次数多）。→ 已确认：使用 Search Commits API。**补充**：Search Commits API 的 `author:` 条件匹配的是 commit 作者身份，不区分仓库归属，会连带返回 fork、参与的组织/他人仓库中的 commit；因此拿到结果后必须再做一次过滤：只保留 `repository.owner.login === GITHUB_USERNAME` 的记录，才符合"只统计自己拥有的仓库"的要求。
3. **日期到时间戳的转换未定义** —— 用户输入的是"日期"，commit 时间戳带时区，边界按 UTC 算还是本地时区算。→ 已确认：按 UTC 自然日（`from` 00:00:00 UTC ～ `to` 23:59:59 UTC）。
4. **commit 内容粒度未定义** —— 是否需要 diff/改动文件，还是只用 commit message。→ 结论：MVP 只用 commit message，不拉取 diff，省 token、逻辑更简单。
5. **两步操作之间的数据传递方式未设计** —— "先显示原始 commit → 用户点击生成总结"这两步之间，第二步要不要重新调用 GitHub。→ 设计决定：第一步拉到的数据保留在前端 state，点击"生成总结"时直接把这份数据 POST 给 `/api/summarize`。
6. **Claude 返回方式未定** —— 流式 vs 一次性等待完整结果。→ 已确认：一次性等待完整结果，MVP 阶段先跑通主流程，流式作为后续可选优化。
7. **异常情况未覆盖** —— PAT 失效/权限不足、GitHub API 限流、开始日期晚于结束日期、区间内无 commit。→ 结论：SPEC 中需包含基本容错（合理错误提示），不需要复杂重试机制。
8. **数据量上限未考虑** —— 若时间段内 commit 很多（跨多个仓库、几百条），Search API 单页最多 100 条、总共 1000 条上限。→ 结论：MVP 阶段直接设上限（如取第一页 100 条），超出时 UI 提示"结果可能被截断"，不做真正分页。

---

## 三、MVP 模块划分

对应"GitHub API → 数据获取 → 数据处理 → Claude API → Markdown → React 展示"这条数据流：

| 模块 | 对应数据流环节 | 文件位置（建议） |
|---|---|---|
| GitHub 数据获取层 | GitHub API → 数据获取 | `lib/github.ts` |
| 数据整理层 | 数据处理（字段提取标准化 → owner 过滤 → 按仓库/日期分组排序） | `lib/github.ts` 内或独立 `lib/transform.ts` |
| API 路由层 | 承上启下，隔离 secret，前后端边界 | `app/api/commits/route.ts`、`app/api/summarize/route.ts` |
| Prompt 构造层 | 数据处理 → Claude API | `lib/prompt.ts` |
| AI 生成层 | Claude API → Markdown | `lib/claude.ts` |
| 前端展示层 | Markdown → React 网页 | `app/page.tsx`、`components/*` |

---

## 四、技术栈与选型理由

第一阶段技术栈（不含数据库/OAuth 相关组件）：

```
Next.js (App Router) + TypeScript      — 整体框架，前后端一体，本地与未来部署代码一致
React + Tailwind CSS                   — 页面与样式
GitHub API（Search Commits API）+ Octokit — GitHub 数据获取，官方 TS SDK，类型完整
Vercel AI SDK + Anthropic Claude        — 生成总结，SDK 对 Anthropic 有原生支持
react-markdown                          — 渲染 Claude 生成的 Markdown 总结
```

选型理由：

1. **GitHub 数据获取用 Octokit + Search Commits API**：官方 SDK 类型完整；Search Commits API（`author:xxx author-date:from..to`）一次调用即可跨仓库拿到结果，逻辑最简单，符合 MVP 精神。已知局限（只索引默认分支、有索引延迟、单次最多 1000 条）在第二节中已记录，暂不处理，作为已知边界。**由于该 API 按作者身份匹配、不区分仓库归属，获取结果后必须再按 `repository.owner.login === GITHUB_USERNAME` 过滤，只保留自己拥有仓库中的 commit**，这一规则已写入模块划分（数据整理层）与开发步骤中。
2. **身份验证用 Personal Access Token（服务端环境变量）**：第一阶段只服务自己一个账号，不需要 OAuth 流程的复杂度，PAT 存 `GITHUB_TOKEN` 即可，未来多用户时再替换为正式 OAuth。
3. **Claude 调用用 Vercel AI SDK**：对 Anthropic 提供原生 provider 支持，API 简洁；本阶段选择**一次性等待完整结果**（非流式），实现更简单，优先跑通主流程，流式输出留作后续迭代项。
4. **react-markdown 渲染结果**：Claude 输出的是 Markdown 文本，直接用 react-markdown 渲染成网页内容，不需要额外的富文本编辑器或转换工具。
5. **不接数据库**：第一阶段每次查询都是"实时拉取 + 实时生成"，两步之间的数据只存在前端 state 里，无需持久化，减少这一阶段需要理解的复杂度。
6. **所有密钥/配置只在服务端使用**：`GITHUB_TOKEN`、`ANTHROPIC_API_KEY`、`GITHUB_USERNAME`（用于构造 Search API 查询的 `author:` 条件，以及结果的 owner 过滤依据）均通过服务端环境变量读取（Next.js Route Handlers 中使用），不加 `NEXT_PUBLIC_` 前缀，确保不会被打包进浏览器端代码。

---

## 五、建议的目录结构

```
git-sum-report/
├── TECHNICAL_PLAN.md               # 本文档
├── SPEC.md                         # 待方案确认后创建
├── PLAN.md                         # 早期整体方向草案，保留作长期参考
├── .env.local                      # GITHUB_TOKEN / ANTHROPIC_API_KEY / GITHUB_USERNAME（gitignore）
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
│   ├── github.ts                   # Octokit 封装 + 分组逻辑
│   ├── claude.ts                   # Vercel AI SDK 封装
│   ├── prompt.ts                   # 构造发给 Claude 的 prompt
│   └── types.ts                    # Commit / GroupedCommits 等共享类型
├── components/
│   ├── DateRangeForm.tsx
│   ├── CommitList.tsx
│   └── SummaryReport.tsx
└── README.md                       # 本地运行说明（PAT/Key 怎么配）
```

---

## 六、分步骤开发计划与验收标准

| 步骤 | 内容 | 验收标准 |
|---|---|---|
| 0 | 用 `create-next-app` 初始化（TypeScript + Tailwind + App Router），配好 `.env.local`（`GITHUB_TOKEN`、`GITHUB_USERNAME`、`ANTHROPIC_API_KEY`） | `npm run dev` 能打开默认首页 |
| 1 | 静态页面骨架：日期输入框 + "查询 GitHub" 按钮（无逻辑） | 页面能看到表单，样式正常，点击无报错（暂无行为） |
| 2 | 【学习/调试步骤】写临时脚本或 API 路由，调用 Octokit 的 Search Commits API（`author:${GITHUB_USERNAME} author-date:from..to`），**不做任何字段处理，原样打印/输出返回的原始 response** | 终端能看到 GitHub 返回的未加工原始 JSON，能在其中确认 `items[].commit.message`、`items[].repository.full_name`、`items[].repository.owner.login`、`items[].commit.author.date` 等字段的实际结构 |
| 3 | 在 `lib/github.ts` 中编写字段提取与标准化逻辑：从原始 response 中取出所需字段，转换为项目自定义的 TypeScript 类型（`Commit`），并按 `repository.owner.login === GITHUB_USERNAME` 过滤 | 给定第 2 步拿到的原始 response，能输出过滤后的、类型化的 `Commit[]`，且只包含自己拥有仓库中的记录 |
| 4 | 在过滤后的数据基础上，按仓库分组、按日期排序 | 给定一批 `Commit[]`，输出结构符合"仓库 → 日期 → message 列表"的分组结果 |
| 5 | 封装 `/api/commits` 路由（POST），接收 `{ start, end }`，返回第 4 步的分组 JSON | 用 `curl -X POST` 或前端发起的 POST 请求验证，能拿到预期结构的 JSON（该路由是 POST，不通过浏览器直接访问验证） |
| 6 | 前端接入：表单提交调用 `/api/commits`（POST），渲染原始 commit 列表 | 输入真实日期区间点查询，页面按仓库/日期正确显示 commit 列表 |
| 7 | 写 `lib/prompt.ts` + `lib/claude.ts`：用 Vercel AI SDK 调 Claude，输入 commit 数据、一次性输出 Markdown（先脱离前端单独测试） | 给定一份 commit JSON，能拿到格式基本符合示例的 Markdown 文本 |
| 8 | 封装 `/api/summarize` 路由（POST） | 用 `curl -X POST` 或前端发起的 POST 请求，传入 commit JSON，能拿到 Markdown 字符串响应（同样不通过浏览器直接访问验证） |
| 9 | 前端加"生成 AI 总结"按钮：调用 `/api/summarize`，用 `react-markdown` 渲染结果 | 点击按钮后页面下方出现渲染好的总结报告，格式接近需求示例 |
| 10 | 补错误处理：日期不合法、无 commit、API 报错时的提示 | 故意输错日期/断网测试，页面有合理提示而非崩溃或白屏 |
| 11 | 整理 README（PAT/Key/用户名配置说明、启动方式） | 照着 README 从零能跑起来 |

---

## 七、需要确认的问题 — 已确认结果

以下四项技术决策已讨论并确认，采用推荐方案：

| 决策项 | 待选方案 | 已确认结论 |
|---|---|---|
| Commit 范围 | 只统计自己拥有的仓库 / 统计所有能访问到的仓库（含 fork、参与的组织与他人仓库） | **只统计自己拥有的仓库** |
| 拉取方案 | GitHub Search Commits API / 逐仓库遍历 REST | **GitHub Search Commits API**（`author:xxx author-date:from..to`） |
| Claude 输出方式 | 一次性等待完整结果 / 流式输出 | **一次性等待完整结果** |
| 时间边界 | UTC 自然日 / 本地时区 | **UTC 自然日**（`from` 00:00:00 UTC ～ `to` 23:59:59 UTC） |

补充规则（本次修正中明确写入方案）：Search Commits API 返回结果需要再按 `repository.owner.login === GITHUB_USERNAME` 过滤，只保留自己拥有仓库中的 commit，排除 fork、参与的组织/他人仓库等干扰。

---

## 八、第一阶段明确不做的事项

以下内容明确排除在第一阶段范围外，留待后续阶段再考虑：

- GitHub OAuth（登录用 PAT 代替）
- 多用户支持
- 数据库
- Prisma
- 缓存
- 用户注册
- 团队 / Organization 维度
- 定时任务
- Vercel 部署

---

## 下一步

本方案已整理为 `SPEC.md`。SPEC.md 经确认后才开始写代码。
