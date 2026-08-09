"use client";

import { useState } from "react";
import { DateRangeForm } from "@/components/DateRangeForm";
import { CommitList } from "@/components/CommitList";
import { SummaryReport } from "@/components/SummaryReport";
import type { CommitsResponse } from "@/lib/types";

export default function Home() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CommitsResponse | null>(null);

  // AI 总结用的是独立的一套状态，跟上面查 commit 的 loading/error 不共用——
  // 两个操作各自独立，互不影响，也符合"点击生成总结不重新查 GitHub"的要求。
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [summaryMarkdown, setSummaryMarkdown] = useState<string | null>(null);

  async function handleQuery() {
    // 防止查询进行中/总结进行中时被重复触发（按钮的 disabled 也会挡，这里是双保险）
    if (loading || summaryLoading) {
      return;
    }

    setError(null);
    setResult(null);
    // 只要发起新查询，就先清掉上一次的 AI 总结——不管这次查询最终成功还是失败，
    // 展示的东西都不该再是"上一次查询"生成的总结
    setSummaryError(null);
    setSummaryMarkdown(null);

    if (!start || !end) {
      setError("请先选择开始日期和结束日期");
      return;
    }

    if (start > end) {
      setError("开始日期不能晚于结束日期");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/commits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ start, end }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(typeof data?.error === "string" ? data.error : "查询失败，请重试");
        return;
      }

      setResult(data as CommitsResponse);
    } catch {
      setError("网络请求失败，请检查网络后重试");
    } finally {
      setLoading(false);
    }
  }

  async function handleSummarize() {
    // result 一定存在才会显示这个按钮；再加上 summaryLoading/loading 双保险，
    // 防止总结进行中重复点击，或者查询进行中意外触发总结（避免总结和查询的结果对不上）
    if (!result || summaryLoading || loading) {
      return;
    }

    setSummaryError(null);
    setSummaryMarkdown(null);
    setSummaryLoading(true);
    try {
      // 直接把已经拿到的 CommitsResponse 传过去，不重新请求 GitHub
      const response = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });

      const data = await response.json();

      if (!response.ok) {
        setSummaryError(
          typeof data?.error === "string" ? data.error : "生成总结失败，请重试",
        );
        return;
      }

      setSummaryMarkdown(data.markdown as string);
    } catch {
      setSummaryError("网络请求失败，请检查网络后重试");
    } finally {
      setSummaryLoading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center gap-8 px-4 py-20">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-gray-900">Git Sum Report</h1>
        <p className="mt-2 text-gray-600">按日期范围查询 GitHub Commit</p>
      </div>

      <DateRangeForm
        start={start}
        end={end}
        onStartChange={setStart}
        onEndChange={setEnd}
        onSubmit={handleQuery}
        loading={loading}
        disabled={summaryLoading}
      />

      {error && <p className="text-sm text-red-600">{error}</p>}

      {result && <CommitList data={result} />}

      {result && (
        <button
          type="button"
          onClick={handleSummarize}
          disabled={summaryLoading || loading}
          className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {summaryLoading ? "正在生成总结…" : "生成 AI 总结"}
        </button>
      )}

      {summaryError && <p className="text-sm text-red-600">{summaryError}</p>}

      {summaryMarkdown && <SummaryReport markdown={summaryMarkdown} />}
    </main>
  );
}
