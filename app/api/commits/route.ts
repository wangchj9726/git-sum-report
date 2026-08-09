import { NextRequest, NextResponse } from "next/server";
import { fetchRawCommits } from "@/lib/github";
import { buildCommitsResponse } from "@/lib/transform";

/**
 * 校验一个值是不是合法的 "YYYY-MM-DD" 日期字符串。
 * 不只检查格式，还会用往返转换的方式挡掉"格式对但日期不存在"的输入
 * （比如 "2026-02-30" 会被 Date 自动进位成 3 月，往返比对就会发现不一致）。
 */
function isValidDateString(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return date.toISOString().slice(0, 10) === value;
}

/**
 * 把 GitHub/Octokit 抛出的错误，翻译成对用户友好的中文提示。
 * 对应 SPEC.md 6.3 的错误场景表格。
 */
function describeGitHubError(error: unknown): string {
  const status = (error as { status?: unknown } | null | undefined)?.status;
  const message = error instanceof Error ? error.message : String(error);

  if (status === 401) {
    return "GitHub 认证失败，请检查 GITHUB_TOKEN 是否有效";
  }
  if (status === 403 && /rate limit/i.test(message)) {
    return "GitHub API 限流，请稍后再试";
  }
  if (status === 403) {
    return "GitHub 认证失败或权限不足，请检查 GITHUB_TOKEN 的 scope";
  }
  return `GitHub 请求失败：${message}`;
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

  const { start, end } = (body ?? {}) as { start?: unknown; end?: unknown };

  // 2. 校验日期格式
  if (!isValidDateString(start) || !isValidDateString(end)) {
    return NextResponse.json(
      { error: "start/end 必须是合法的 YYYY-MM-DD 日期" },
      { status: 400 },
    );
  }

  // 3. 校验 start <= end
  const startTime = new Date(`${start}T00:00:00Z`).getTime();
  const endTime = new Date(`${end}T00:00:00Z`).getTime();
  if (startTime > endTime) {
    return NextResponse.json(
      { error: "start 不能晚于 end" },
      { status: 400 },
    );
  }

  // 4. 服务端配置检查（缺 token/用户名是我们自己的配置问题，不是 GitHub 的错，用 500）
  const username = process.env.GITHUB_USERNAME;
  if (!process.env.GITHUB_TOKEN || !username) {
    return NextResponse.json(
      { error: "服务端未正确配置 GITHUB_TOKEN / GITHUB_USERNAME" },
      { status: 500 },
    );
  }

  // 5. 调用已有的数据获取 + 转换函数
  try {
    const raw = await fetchRawCommits(start, end);
    const result = buildCommitsResponse(start, end, raw, username);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: describeGitHubError(error) },
      { status: 502 },
    );
  }
}
