import { Octokit } from "octokit";
import type { Commit } from "./types";

/**
 * GitHub Search Commits API 原始 response 中，我们实际用到的字段
 * （对应 SPEC.md 7.3，在 Step 2 已经用真实请求确认过这个结构）。
 * 这里只声明用到的字段，不是 GitHub 返回的完整结构。
 */
export type RawSearchCommitItem = {
  sha: string;
  html_url: string;
  commit: {
    message: string;
    author: {
      date: string;
    };
  };
  repository: {
    full_name: string;
    owner: {
      login: string;
    };
  };
};

export type RawSearchCommitsResponse = {
  total_count: number;
  incomplete_results: boolean;
  items: RawSearchCommitItem[];
};

function getOctokit(): Octokit {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("缺少 GITHUB_TOKEN 环境变量");
  }
  return new Octokit({ auth: token });
}

/**
 * 数据获取：调用 GitHub Search Commits API，按时间范围拉取
 * 「作者是 GITHUB_USERNAME」的 commit。返回未经处理的原始 response.data。
 *
 * 注意：这一步的查询条件按作者身份匹配，不区分仓库归属 —— owner 过滤
 * 要在拿到结果之后单独做（见 filterOwnedItems）。
 */
export async function fetchRawCommits(
  start: string,
  end: string,
): Promise<RawSearchCommitsResponse> {
  const username = process.env.GITHUB_USERNAME;
  if (!username) {
    throw new Error("缺少 GITHUB_USERNAME 环境变量");
  }

  const octokit = getOctokit();
  const query = `author:${username} author-date:${start}..${end}`;

  const response = await octokit.rest.search.commits({
    q: query,
    per_page: 100,
  });

  return response.data as RawSearchCommitsResponse;
}

/**
 * Owner 过滤：只保留 repository 属于目标账号自己的记录。
 * 依据 SPEC 4.2 的关键规则 —— Search API 会连带返回 fork / 参与的组织或
 * 他人仓库中的 commit，必须按 repository.owner.login 再过滤一次。
 *
 * 在原始 item 上过滤，而不是转换成 Commit 之后再过滤，
 * 是因为 owner 信息（repository.owner.login）只存在于原始结构里，
 * 标准化后的 Commit 类型里没有单独的 owner 字段。
 */
export function filterOwnedItems(
  items: RawSearchCommitItem[],
  ownerLogin: string,
): RawSearchCommitItem[] {
  return items.filter((item) => item.repository.owner.login === ownerLogin);
}

/**
 * 字段提取 + 标准化：把一条 GitHub 原始 item（字段多、嵌套深、类型不受我们控制）
 * 转换成本项目自己定义的 Commit 类型（字段少、扁平、类型由我们定义）。
 */
export function toCommit(item: RawSearchCommitItem): Commit {
  return {
    sha: item.sha,
    message: item.commit.message,
    authorDate: item.commit.author.date,
    url: item.html_url,
    repository: item.repository.full_name,
  };
}

/**
 * Step 3 的完整流程：拉取原始数据 → owner 过滤 → 提取标准化成 Commit[]。
 * 不做分组、不做排序（那是 Step 4 的事）。
 */
export async function getNormalizedCommits(
  start: string,
  end: string,
): Promise<Commit[]> {
  const username = process.env.GITHUB_USERNAME;
  if (!username) {
    throw new Error("缺少 GITHUB_USERNAME 环境变量");
  }

  const raw = await fetchRawCommits(start, end);
  const ownedItems = filterOwnedItems(raw.items, username);
  return ownedItems.map(toCommit);
}
