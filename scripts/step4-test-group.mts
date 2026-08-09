/**
 * Step 4（学习/调试脚本，非正式业务代码）
 *
 * 目的：验证 lib/transform.ts 的分组/排序/装配逻辑，用的还是 Step 2 保存下来的
 * 真实 GitHub 数据（fixtures/step2-raw-response.json），不重新调用 GitHub API。
 *
 * 运行方式：
 *   node --env-file=.env.local scripts/step4-test-group.mts
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildCommitsResponse } from "../lib/transform.ts";
import type { RawSearchCommitsResponse } from "../lib/github.ts";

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

const start = "2026-06-01";
const end = "2026-06-30";

const result = buildCommitsResponse(start, end, raw, GITHUB_USERNAME);

console.log("---最终 CommitsResponse---");
console.log(JSON.stringify(result, null, 2));
