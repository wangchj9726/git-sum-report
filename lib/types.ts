// 项目内部使用的标准化 commit 类型（对应 SPEC.md 7.1）。
// 这是"提取字段 + 标准化"这一步的输出目标：把 GitHub 原始 response 的
// 嵌套结构，收敛成一个扁平、精简、类型明确的对象。
export type Commit = {
  sha: string;
  message: string;
  authorDate: string; // ISO 时间戳，原样保留自 GitHub（带时区），未来分组时再处理时区
  url: string; // commit 的 html_url
  repository: string; // full_name，如 "wangchj9726/ai_news_digest"；Step 4 按仓库分组要用到
};

// 以下类型对应 SPEC.md 7.2，是 Step 4「按仓库/日期分组」的输出结构。

export type DateGroup = {
  date: string; // "YYYY-MM-DD"，取 authorDate 的 UTC 日期部分
  commits: Commit[];
};

export type RepoGroup = {
  repository: string; // full_name，如 "wangchj9726/ai_news_digest"
  dates: DateGroup[];
};

export type CommitsResponse = {
  start: string;
  end: string;
  totalCount: number; // owner 过滤后最终保留下来的 commit 数量
  truncated: boolean; // GitHub Search API 是否还有未取到的结果（total_count > 实际拿到的 items 数）
  repositories: RepoGroup[];
};
