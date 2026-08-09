import ReactMarkdown from "react-markdown";

/**
 * Step 9：把 /api/summarize 返回的 Markdown 字符串渲染成网页。
 * 只做展示，不做任何数据处理——内容已经是 Claude 生成好的最终文本。
 */
type SummaryReportProps = {
  markdown: string;
};

export function SummaryReport({ markdown }: SummaryReportProps) {
  return (
    <div className="w-full rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="prose prose-sm max-w-none">
        <ReactMarkdown>{markdown}</ReactMarkdown>
      </div>
    </div>
  );
}
