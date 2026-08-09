import type { Commit, CommitsResponse, DateGroup, RepoGroup } from "./types";
import {
  filterOwnedItems,
  toCommit,
  type RawSearchCommitsResponse,
} from "./github.ts";

/**
 * 取 authorDate 的 UTC 日期部分（YYYY-MM-DD）。
 *
 * 注意：Step 2 观察原始数据时发现 authorDate 是带时区的时间戳
 * （如 "2026-06-06T13:31:01.000-05:00"），不能直接截取字符串前 10 位，
 * 必须先转换成 UTC 时刻再取日期，否则跨时区可能会把 commit 分到错误的日期。
 */
function toUTCDateString(authorDate: string): string {
  return new Date(authorDate).toISOString().slice(0, 10);
}

/**
 * Step 4 核心：把 Step 3 产出的、已经 owner 过滤 + 标准化的 Commit[]
 * 按 repository 分组 → 组内按 UTC 日期分组 → 组内按时间升序排序。
 *
 * 输入的 commits 不要求预先排序或分组，本函数自己完成全部整理。
 */
export function groupCommits(commits: Commit[]): RepoGroup[] {
  // 第一步：按 repository 分组
  const byRepository = new Map<string, Commit[]>();
  for (const commit of commits) {
    const list = byRepository.get(commit.repository) ?? [];
    list.push(commit);
    byRepository.set(commit.repository, list);
  }

  const repoGroups: RepoGroup[] = [];
  for (const [repository, repoCommits] of byRepository) {
    // 第二步：组内按 UTC 日期分组
    const byDate = new Map<string, Commit[]>();
    for (const commit of repoCommits) {
      const date = toUTCDateString(commit.authorDate);
      const list = byDate.get(date) ?? [];
      list.push(commit);
      byDate.set(date, list);
    }

    // 第三步：组内按 authorDate 时间升序排序；日期组本身也按日期升序排列
    const dateGroups: DateGroup[] = Array.from(byDate.entries())
      .map(([date, dateCommits]): DateGroup => ({
        date,
        commits: [...dateCommits].sort(
          (a, b) =>
            new Date(a.authorDate).getTime() - new Date(b.authorDate).getTime(),
        ),
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    repoGroups.push({ repository, dates: dateGroups });
  }

  // repository 分组之间没有 SPEC 强制的顺序要求，这里按名称排序，
  // 只是为了让输出结果稳定、可预测，方便测试和阅读。
  return repoGroups.sort((a, b) => a.repository.localeCompare(b.repository));
}

/**
 * Step 4 完整装配：从「原始 GitHub response」直接产出 SPEC 7.2 定义的
 * CommitsResponse。内部复用 Step 3 已经确认的 filterOwnedItems / toCommit，
 * 不重复、不修改那两个函数的逻辑。
 *
 * 这是一个纯函数（不发请求），raw 由调用方提供 —— Step 5 的 /api/commits
 * 会先调用 lib/github.ts 的 fetchRawCommits 拿到 raw，再传给这个函数；
 * 本次 Step 4 的测试脚本则直接喂 Step 2 保存下来的真实 fixture。
 */
export function buildCommitsResponse(
  start: string,
  end: string,
  raw: RawSearchCommitsResponse,
  ownerLogin: string,
): CommitsResponse {
  const ownedItems = filterOwnedItems(raw.items, ownerLogin);
  const commits = ownedItems.map(toCommit);

  return {
    start,
    end,
    totalCount: commits.length, // owner 过滤后最终保留下来的 commit 数量
    truncated: raw.total_count > raw.items.length, // GitHub 端是否还有没取到的结果
    repositories: groupCommits(commits),
  };
}
