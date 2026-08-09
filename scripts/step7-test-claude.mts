/**
 * Step 7（学习/调试脚本，非正式业务代码）
 *
 * 目的：验证 lib/prompt.ts + lib/claude.ts 能不能把一份真实的 CommitsResponse
 * 变成符合 SPEC 8.2 格式的中文 Markdown 总结。用的是 Step 5 真实 curl 到的数据
 * （fixtures/step5-commits-response.json），不重新调用 GitHub API。
 *
 * 运行方式：
 *   node --env-file=.env.local scripts/step7-test-claude.mts
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSummaryPrompt, SUMMARY_SYSTEM_PROMPT } from "../lib/prompt.ts";
import { generateSummary } from "../lib/claude.ts";
import type { CommitsResponse } from "../lib/types.ts";

const fixturePath = fileURLToPath(
  new URL("./fixtures/step5-commits-response.json", import.meta.url),
);
const data: CommitsResponse = JSON.parse(readFileSync(fixturePath, "utf-8"));

console.log("---喂给 Claude 的 user prompt---");
const prompt = buildSummaryPrompt(data);
console.log(prompt);

console.log("\n---调用 Claude，等待完整结果（非流式）---");
const markdown = await generateSummary(SUMMARY_SYSTEM_PROMPT, prompt);

console.log("\n---Claude 返回的 Markdown---");
console.log(markdown);
