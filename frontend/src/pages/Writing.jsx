import { useCallback, useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import ResultCard from "../components/ResultCard";
import { API_URL } from "../config";


const DEFAULT_FALLBACK_TOPIC =
  "Some people believe schools should teach practical life skills such as budgeting and time management alongside traditional subjects. Do you agree or disagree? Give reasons and examples.";

export default function Writing() {
  const appContext = useApp();
  const { user } = appContext;
  const addResult =
    appContext.addResult || appContext.addProgressEntry || appContext.recordResult;

  const [topic, setTopic] = useState("");
  const [topicHistory, setTopicHistory] = useState([]);
  const [loadingTopic, setLoadingTopic] = useState(true);
  const [essay, setEssay] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState(null);

  const fetchAiTopic = useCallback(
    async (knownTopics = []) => {
      setLoadingTopic(true);
      setError("");
      try {
        const res = await fetch(`${API_URL}/api/ai/writing-topic`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            level: user?.grade ? `${user.grade} / CEFR B1` : "CEFR B1 / IELTS Band 5.5",
            previousTopics: knownTopics,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const nextTopic =
          typeof data?.topic === "string" && data.topic.trim()
            ? data.topic.trim()
            : DEFAULT_FALLBACK_TOPIC;

        setTopic(nextTopic);
        setTopicHistory((prev) => [...prev.slice(-6), nextTopic]);
      } catch {
        setTopic(DEFAULT_FALLBACK_TOPIC);
      } finally {
        setLoadingTopic(false);
      }
    },
    [user?.grade]
  );

  useEffect(() => {
    fetchAiTopic([]);
  }, [fetchAiTopic]);

  const wordCount = useMemo(() => {
    const trimmed = essay.trim();
    if (!trimmed) return 0;
    return trimmed.split(/\s+/).filter(Boolean).length;
  }, [essay]);

  const handleCheckEssay = async (e) => {
    e.preventDefault();
    setError("");

    if (!essay.trim()) {
      setError("Tekshirish uchun avval yozma javob kiriting.");
      return;
    }

    if (!topic.trim()) {
      setError("AI mavzusi hali yuklanmadi. Biroz kuting yoki «Yangi AI mavzu»ni bosing.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/ai/writing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: topic,
          essay: essay.trim(),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        throw new Error(data?.message || "AI tekshiruvida xatolik yuz berdi.");
      }

      const rawScore = Number(data?.scorePercent ?? data?.score ?? 15);
      const scorePercent = Number.isFinite(rawScore)
        ? Math.max(0, Math.min(100, Math.round(rawScore)))
        : 15;

      const resultPayload = {
        scorePercent,
        bandOrLevel: data?.bandOrLevel || "B1 / Band 5.0",
        feedback: data?.feedback || "Javob AI tomonidan baholandi.",
        errors: Array.isArray(data?.errors) ? data.errors : [],
      };

      setEvaluation(resultPayload);

      if (typeof addResult === "function") {
        const todayStr = new Date().toISOString().slice(0, 10);
        addResult({
          id: `writing-${Date.now()}`,
          section: "Writing",
          skill: "writing",
          score: scorePercent,
          date: todayStr,
          level: resultPayload.bandOrLevel,
          meta: `${wordCount} so‘z • ${resultPayload.errors.length} ta kamchilik`,
        });
      }
    } catch (err) {
      setError(err.message || "Tekshirishda xatolik yuz berdi.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              Writing — AI mavzusi va qattiq tekshiruv
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Mavzuni AI tuzadi. Savolga zid, ma’nosiz yoki sifatsiz javoblarga past foiz beriladi.
            </p>
          </div>

          <button
            type="button"
            disabled={loadingTopic || submitting}
            onClick={() => {
              setEvaluation(null);
              fetchAiTopic(topicHistory);
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
          >
            {loadingTopic ? "AI mavzu tuzmoqda..." : "Yangi AI mavzu"}
          </button>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-blue-600 dark:text-blue-400 mb-1.5">
            AI bergan mavzu
          </p>
          {loadingTopic ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              AI mavzu tayyorlayapti...
            </p>
          ) : (
            <p className="text-sm sm:text-base font-medium leading-relaxed text-slate-800 dark:text-slate-200">
              {topic}
            </p>
          )}
        </div>

        <form onSubmit={handleCheckEssay} className="space-y-4">
          <div>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
              <span>Javobingizni yozing</span>
              <span>So‘zlar soni: {wordCount}</span>
            </div>
            <textarea
              rows={8}
              value={essay}
              onChange={(e) => setEssay(e.target.value)}
              placeholder="Berilgan mavzu bo‘yicha javobingizni shu yerga yozing..."
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 p-4 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {error && (
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || loadingTopic}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition"
          >
            {submitting ? "AI tekshirmoqda..." : "AI orqali tekshirish"}
          </button>
        </form>
      </div>

      {evaluation && (
        <ResultCard
          title={`Writing natijasi (${evaluation.bandOrLevel})`}
          score={`${evaluation.scorePercent}%`}
          feedback={evaluation.feedback}
          errors={evaluation.errors}
        />
      )}
    </div>
  );
}