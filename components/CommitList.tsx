import type { CommitsResponse } from "@/lib/types";

/**
 * Step 6：把 /api/commits 返回的 CommitsResponse 渲染成原始 commit 列表。
 * 对应 SPEC.md 8.1 的展示格式：仓库 → 日期 → commit message 列表。
 * 只做展示，不做任何数据处理 —— 数据已经在 lib/transform.ts 里分组排序好了。
 */
type CommitListProps = {
  data: CommitsResponse;
};

export function CommitList({ data }: CommitListProps) {
  if (data.repositories.length === 0) {
    return (
      <p className="w-full text-center text-sm text-gray-600">
        {data.start} ～ {data.end} 期间没有查到 commit 记录。
      </p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-6">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold text-gray-900">GitHub Commits</h2>
        <span className="text-sm text-gray-500">
          {data.start} ～ {data.end} · 共 {data.totalCount} 条
          {data.truncated ? "（结果可能被截断）" : ""}
        </span>
      </div>

      {data.repositories.map((repo) => (
        <div key={repo.repository} className="rounded-lg border border-gray-200 p-4">
          <h3 className="font-medium text-gray-900">{repo.repository}</h3>

          {repo.dates.map((dateGroup) => (
            <div key={dateGroup.date} className="mt-3">
              <p className="text-sm font-medium text-gray-700">{dateGroup.date}</p>
              <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-gray-600">
                {dateGroup.commits.map((commit) => (
                  <li key={commit.sha}>
                    <a
                      href={commit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-blue-600 hover:underline"
                    >
                      {commit.message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
