/**
 * Step 2（学习/调试脚本，非正式业务代码）
 *
 * 目的：只是连上 GitHub Search Commits API，把原始 response 原样打印出来，
 * 用来观察真实的字段结构。不做字段提取、不做 owner 过滤、不做分组 —— 那些是 Step 3/4 的事。
 *
 * 运行方式：
 *   node --env-file=.env.local scripts/step2-explore-github.mjs
 */
import { Octokit } from "octokit";

const { GITHUB_TOKEN, GITHUB_USERNAME } = process.env;

if (!GITHUB_TOKEN || !GITHUB_USERNAME) {
  console.error("缺少 GITHUB_TOKEN 或 GITHUB_USERNAME，请确认 .env.local 已填好，并用 --env-file=.env.local 运行本脚本。");
  process.exit(1);
}

// 先写死测试用的时间区间，对应 SPEC 4.1 的 UTC 自然日规则
const start = "2026-06-01";
const end = "2026-06-30";
const query = `author:${GITHUB_USERNAME} author-date:${start}..${end}`;

const octokit = new Octokit({ auth: GITHUB_TOKEN });

console.log("查询条件 (q):", query);
console.log("---");

const response = await octokit.rest.search.commits({
  q: query,
  per_page: 100,
});

console.log("HTTP status:", response.status);
console.log("total_count:", response.data.total_count);
console.log("本次拿到的 items 数量:", response.data.items.length);
console.log("---原始 response.data（未做任何处理）---");
console.log(JSON.stringify(response.data, null, 2));
