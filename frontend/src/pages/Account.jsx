import { useMemo } from "react";
import { useApp } from "../context/AppContext";
import GrowthChart from "../components/GrowthChart";

export default function Account() {
  const { user, results } = useApp();

  const stats = useMemo(() => {
    const list = Array.isArray(results) ? results : [];
    const totalCount = list.length;
    if (totalCount === 0) {
      return { totalCount: 0, avgScore: 0, bestScore: 0 };
    }
    const sum = list.reduce((acc, item) => acc + (Number(item?.score) || 0), 0);
    const max = list.reduce(
      (best, item) => Math.max(best, Number(item?.score) || 0),
      0
    );
    return {
      totalCount,
      avgScore: Math.round(sum / totalCount),
      bestScore: Math.round(max),
    };
  }, [results]);

  return (
    <div className="w-full max-w-[1380px] mx-auto px-5 sm:px-7 py-6 space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 flex items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white font-bold text-xl flex items-center justify-center shrink-0 shadow-sm">
            {(user?.name || "O").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
              {user?.name || "O‘quvchi"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {user?.grade ? `${user.grade} • ` : ""}SpeakBridge AI o‘quvchisi
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Jami topshirilgan
          </p>
          <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            {stats.totalCount} ta
          </p>
          <p className="text-xs font-medium text-blue-500 mt-2">
            Mashq va Mock Exam
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            O‘rtacha natija
          </p>
          <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            {stats.avgScore}%
          </p>
          <p className="text-xs font-medium text-blue-500 mt-2">
            Barcha bo‘limlar bo‘yicha
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Eng yuqori ball
          </p>
          <p className="text-3xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            {stats.bestScore}%
          </p>
          <p className="text-xs font-medium text-blue-500 mt-2">
            Shaxsiy rekord
          </p>
        </div>
      </div>

      <GrowthChart results={results} />

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Natijalar tarixi
        </h3>
        {Array.isArray(results) && results.length > 0 ? (
          <div className="space-y-3">
            {results.map((item, index) => (
              <div
                key={item?.id || index}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-4 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item?.section || item?.skill || "Mashq"}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {item?.date || ""}
                    {item?.meta ? ` • ${item.meta}` : ""}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-emerald-500">
                    {Number(item?.score) || 0}%
                  </p>
                  {item?.level && (
                    <p className="text-xs text-blue-500 mt-0.5">{item.level}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Hozircha topshirilgan natijalar yo‘q.
          </p>
        )}
      </div>
    </div>
  );
}
