/**
 * Step 6：从纯静态骨架升级为受控表单。
 * 不在这里管理状态、不在这里发请求 —— 状态和请求逻辑都交给父组件（app/page.tsx），
 * 这个组件只负责："当前值长什么样" + "用户操作时通知父组件"。
 */
type DateRangeFormProps = {
  start: string;
  end: string;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  onSubmit: () => void;
  loading: boolean;
  /** 额外的禁用条件（比如正在生成 AI 总结），只影响是否可点，不影响按钮文案 */
  disabled?: boolean;
};

export function DateRangeForm({
  start,
  end,
  onStartChange,
  onEndChange,
  onSubmit,
  loading,
  disabled = false,
}: DateRangeFormProps) {
  return (
    <div className="flex w-full flex-col gap-4 rounded-lg border border-gray-200 bg-white p-6 shadow-sm sm:flex-row sm:items-end sm:gap-3">
      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor="start-date" className="text-sm font-medium text-gray-700">
          开始日期
        </label>
        <input
          id="start-date"
          type="date"
          value={start}
          onChange={(event) => onStartChange(event.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <div className="flex flex-1 flex-col gap-1">
        <label htmlFor="end-date" className="text-sm font-medium text-gray-700">
          结束日期
        </label>
        <input
          id="end-date"
          type="date"
          value={end}
          onChange={(event) => onEndChange(event.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none"
        />
      </div>

      <button
        type="button"
        onClick={onSubmit}
        disabled={loading || disabled}
        className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "查询中…" : "查询 GitHub"}
      </button>
    </div>
  );
}
