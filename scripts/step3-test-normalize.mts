/**
 * Step 3（学习/调试脚本，非正式业务代码）
 *
 * 目的：验证 lib/github.ts 里的「owner 过滤」和「字段提取/标准化」逻辑，
 * 用的是 Step 2 已经拿到的真实 GitHub 数据（fixtures/step2-raw-response.json），
 * 不重新发起网络请求 —— 这样可以把"数据处理"和"数据获取"分开验证。
 *
 * 运行方式：
 *   node --env-file=.env.local scripts/step3-test-normalize.mts
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  filterOwnedItems,
  toCommit,
  type RawSearchCommitsResponse,
} from "../lib/github.ts";

const { GITHUB_USERNAME } = process.env;
if (!GITHUB_USERNAME) {
  console.error("缺少 GITHUB_USERNAME，请用 --env-file=.env.local 运行本脚本。");
  process.exit(1);
}

const fixturePath = fileURLToPath(
  new URL("./fixtures/step2-raw-response.json", import.meta.url),
);
const raw: RawSearchCommitsResponse = JSON.parse(
  readFileSync(fixturePath, "utf-8"),
);

console.log("GitHub 原始记录数量 (raw.items.length):", raw.items.length);

const ownedItems = filterOwnedItems(raw.items, GITHUB_USERNAME);
console.log(
  `owner 过滤后的记录数量（repository.owner.login === "${GITHUB_USERNAME}"）:`,
  ownedItems.length,
);

const commits = ownedItems.map(toCommit);
console.log("---标准化后的 Commit[]---");
console.log(JSON.stringify(commits, null, 2));
