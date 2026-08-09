import { NextRequest, NextResponse } from "next/server";
import type { CommitsResponse } from "@/lib/types";
import { buildSummaryPrompt, SUMMARY_SYSTEM_PROMPT } from "@/lib/prompt";
import { generateSummary } from "@/lib/claude";

/**
 * 校验请求体的基本结构：只检查 CommitsResponse 顶层字段和 repositories
 * 数组每一项的形状，不深入校验 dates/commits 内部——那部分如果有问题，
 * 会在调用 buildSummaryPrompt 时被下面的 try/catch 兜住。
 */
function isValidCommitsResponse(value: unknown): value is CommitsResponse {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const body = value as Record<string, unknown>;

  if (typeof body.start !== "string" || typeof body.end !== "string") {
    return false;
  }
  if (typeof body.totalCount !== "number" || typeof body.truncated !== "boolean") {
    return false;
  }
  if (!Array.isArray(body.repositories)) {
    return false;
  }

  return body.repositories.every((repo) => {
    if (typeof repo !== "object" || repo === null) {
      return false;
    }
    const r = repo as Record<string, unknown>;
    return typeof r.repository === "string" && Array.isArray(r.dates);
  });
}

export async function POST(request: NextRequest) {
  // 1. 解析请求体
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "请求体必须是合法的 JSON" },
      { status: 400 },
    );
  }

  // 2. 校验请求体基本结构
  if (!isValidCommitsResponse(body)) {
    return NextResponse.json(
      { error: "请求体不是合法的 CommitsResponse 结构" },
      { status: 400 },
    );
  }

  // 3. 没有 commit 就没什么好总结的，直接返回一句提示，不调用 Claude（不花钱、不等待）
  if (body.repositories.length === 0) {
    return NextResponse.json(
      { markdown: "该时间段没有 commit 记录，无法生成总结。" },
      { status: 200 },
    );
  }

  // 4. 服务端配置检查（缺 key 是我们自己的配置问题，不是 Claude 的错，用 500）
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json(
      { error: "服务端未正确配置 ANTHROPIC_API_KEY" },
      { status: 500 },
    );
  }

  // 5. 构造 prompt（数据结构本身合法，但内部字段不完整时，这里可能抛错）
  let prompt: string;
  try {
    prompt = buildSummaryPrompt(body);
  } catch {
    return NextResponse.json(
      { error: "CommitsResponse 内容不完整，无法生成总结" },
      { status: 400 },
    );
  }

  // 6. 调用 Claude
  try {
    const markdown = await generateSummary(SUMMARY_SYSTEM_PROMPT, prompt);
    return NextResponse.json({ markdown }, { status: 200 });
  } catch (error) {
    console.error("调用 Claude 生成总结失败：", error);
    return NextResponse.json(
      { error: "生成总结失败，请重试" },
      { status: 502 },
    );
  }
}
