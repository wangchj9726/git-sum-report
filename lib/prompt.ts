import type { CommitsResponse } from "./types";

/**
 * Prompt 构造层：只负责把 CommitsResponse 转成文字，不调用任何 API。
 * 这里拼出来的两段文字，会原样交给 lib/claude.ts 去调用 Claude。
 */

// 固定的角色设定 + 输出格式要求，跟"这次查询的是哪些 commit"无关，
// 所以是一个常量，不随每次请求变化。
export const SUMMARY_SYSTEM_PROMPT = `你是一个帮开发者整理 GitHub 项目活动的助手。
用户会给你一段时间范围内、按仓库和日期分组的 commit 记录，你需要阅读这些 commit message，
用中文写一份 Markdown 格式的项目活动总结。

严格按以下结构输出，不要添加多余的文字说明：

# GitHub 项目活动总结

查询时间：
{开始日期} ～ {结束日期}

对每一个仓库，依次输出：

## {仓库名}

### 项目活动
（用 1-3 句话概括这个仓库在这段时间主要做了什么，不要逐条复述 commit）

### Commit 记录
（把这个仓库的每条 commit message 翻译/整理成简洁的中文，一行一个要点）

### 总结
（1-2 句话，总结这个仓库这段时间的工作性质，比如是新功能开发、bug 修复、还是日常维护）

如果某个时间段完全没有 commit，就只输出标题和查询时间，说明这段时间没有 commit 记录。`;

/**
 * 把 CommitsResponse 转成一段结构化的文字，作为 user prompt 交给 Claude 阅读。
 * 这里只是老老实实地把数据转成文字，不做任何"总结"——总结是 Claude 的活。
 */
export function buildSummaryPrompt(data: CommitsResponse): string {
  const header = `查询时间：${data.start} ～ ${data.end}\n共 ${data.totalCount} 条 commit${data.truncated ? "（注意：结果可能被截断，不是全部记录）" : ""}`;

  if (data.repositories.length === 0) {
    return `${header}\n\n这段时间没有任何 commit 记录。`;
  }

  const repoSections = data.repositories.map((repo) => {
    const dateSections = repo.dates.map((dateGroup) => {
      const messages = dateGroup.commits
        .map((commit) => `  - ${commit.message}`)
        .join("\n");
      return `${dateGroup.date}\n${messages}`;
    });

    return `仓库：${repo.repository}\n${dateSections.join("\n")}`;
  });

  return `${header}\n\n${repoSections.join("\n\n")}`;
}
