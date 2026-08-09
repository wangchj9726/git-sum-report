import { generateText } from "ai";
import { anthropic } from "@ai-sdk/anthropic";

/**
 * AI 生成层：只负责"把 prompt 交给 Claude、等完整结果、把文本拿出来"，
 * 不知道、也不关心 CommitsResponse 长什么样——那是 lib/prompt.ts 的事。
 *
 * 一次性等待完整结果（非流式），对应 SPEC.md 4.4 的技术决策。
 */
export async function generateSummary(
  system: string,
  prompt: string,
): Promise<string> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("缺少 ANTHROPIC_API_KEY 环境变量");
  }

  const { text } = await generateText({
    model: anthropic("claude-sonnet-5"),
    system,
    prompt,
  });

  return text;
}
