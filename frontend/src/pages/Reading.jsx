import { useEffect, useMemo, useState } from "react";
import { useApp } from "../context/AppContext";
import * as readingTextsModule from "../data/readingTexts";
import ResultCard from "../components/ResultCard";
import { API_URL } from "../config";


const AUTO_COUNT = 10;
const AI_COUNT = 5;
const MAX_VIOLATIONS = 3;

function ensureReadingQuestions(rawPassage, title) {
  const existing = Array.isArray(rawPassage?.questions) ? rawPassage.questions : [];

  const existingAuto = existing.filter(
    (q) => q && q.gradedBy !== "ai" && q.type !== "open-text" && q.type !== "ai"
  );
  const existingAi = existing.filter(
    (q) => q && (q.gradedBy === "ai" || q.type === "open-text" || q.type === "ai")
  );

  const autoQuestions = Array.from({ length: AUTO_COUNT }, (_, i) => {
    const found = existingAuto[i];
    if (found && Array.isArray(found.options) && found.options.length >= 2) {
      const cleanOptions = found.options.map((o, idx) =>
        String(o || "").trim() || `Option ${idx + 1}`
      );
      const safeCorrectIdx =
        typeof found.correctIndex === "number" &&
        found.correctIndex >= 0 &&
        found.correctIndex < cleanOptions.length
          ? found.correctIndex
          : 0;

      return {
        id: found.id || `r-auto-${i + 1}`,
        number: i + 1,
        gradedBy: "system",
        type: "multiple-choice",
        question:
          String(found.question || "").trim() ||
          `(${title}) Question ${i + 1}: Which statement is supported by the passage?`,
        options: cleanOptions,
        correctIndex: safeCorrectIdx,
        correctAnswer: cleanOptions[safeCorrectIdx],
      };
    }

    const opts = [
      "The passage directly supports this idea",
      "The passage contradicts this statement",
      "The passage does not mention this detail",
      "This only applies to ancient times",
    ];
    return {
      id: `r-auto-${i + 1}`,
      number: i + 1,
      gradedBy: "system",
      type: "multiple-choice",
      question: `(${title}) Test savol #${i + 1}: Matnning asosiy mazmuniga mos javobni tanlang.`,
      options: opts,
      correctIndex: 0,
      correctAnswer: opts[0],
    };
  });

  const aiQuestions = Array.from({ length: AI_COUNT }, (_, i) => {
    const found = existingAi[i];
    if (found && String(found.question || "").trim()) {
      return {
        id: found.id || `r-ai-${i + 1}`,
        number: AUTO_COUNT + i + 1,
        gradedBy: "ai",
        type: "open-text",
        question: String(found.question).trim(),
        sampleAnswer: String(found.sampleAnswer || "").trim(),
      };
    }

    const prompts = [
      `Summarize the main message of "${title}" in 2-3 clear sentences based on the text.`,
      `Explain one key challenge or point mentioned in "${title}" using your own words.`,
      `How does "${title}" connect to real life or modern society according to the passage?`,
      `Write a short conclusion about what readers should take away from "${title}".`,
      `Do you agree with the main viewpoint in "${title}"? Explain why in 2-3 sentences.`,
    ];

    return {
      id: `r-ai-${i + 1}`,
      number: AUTO_COUNT + i + 1,
      gradedBy: "ai",
      type: "open-text",
      question: prompts[i] || prompts[0],
      sampleAnswer: "",
    };
  });

  return [...autoQuestions, ...aiQuestions];
}

function normalizePassageItem(item, index) {
  const title = String(item?.title || `${index + 1}-hikoya`).trim();
  const body = String(
    item?.passage || item?.text || item?.content || item?.body || ""
  ).trim();

  return {
    id: item?.id || `reading-${index + 1}`,
    orderLabel: item?.orderLabel || `${index + 1}-hikoya`,
    title,
    level: item?.level || "B2–C1",
    passage: body,
    questions: ensureReadingQuestions(item, title),
  };
}

export default function Reading() {
  const appContext = useApp();
  const addResult =
    appContext.addResult || appContext.addProgressEntry || appContext.recordResult;
  const contextReadingTests = Array.isArray(appContext.readingTests)
    ? appContext.readingTests
    : [];

  const defaultReadingTexts = useMemo(() => {
    if (Array.isArray(readingTextsModule.readingTexts)) {
      return readingTextsModule.readingTexts;
    }
    if (Array.isArray(readingTextsModule.default)) {
      return readingTextsModule.default;
    }
    const firstArray = Object.values(readingTextsModule).find((val) =>
      Array.isArray(val)
    );
    return firstArray || [];
  }, []);

  const allPassages = useMemo(() => {
    let customStored = [];
    try {
      const raw = JSON.parse(
        localStorage.getItem("speakbridge_reading_tests") || "[]"
      );
      if (Array.isArray(raw)) customStored = raw;
    } catch {
      customStored = [];
    }

    const merged = [
      ...customStored,
      ...contextReadingTests,
      ...defaultReadingTexts,
    ];

    const seen = new Set();
    const unique = [];
    for (const item of merged) {
      const key = String(item?.id || item?.title || unique.length);
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(normalizePassageItem(item, unique.length));
    }

    return unique;
  }, [contextReadingTests, defaultReadingTexts]);

  const [selectedId, setSelectedId] = useState(null);
  const [autoAnswers, setAutoAnswers] = useState({});
  const [aiAnswers, setAiAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [summary, setSummary] = useState(null);

  const [violations, setViolations] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [lastReason, setLastReason] = useState("");

  useEffect(() => {
    if (selectedId && !allPassages.some((p) => p.id === selectedId)) {
      setSelectedId(null);
    }
  }, [allPassages, selectedId]);

  const activePassage = useMemo(
    () => allPassages.find((p) => p.id === selectedId) || null,
    [allPassages, selectedId]
  );

  useEffect(() => {
    if (!activePassage || isLocked || summary || submitting) return;

    let lastViolationTime = 0;

    const recordViolation = (reason) => {
      const now = Date.now();
      if (now - lastViolationTime < 1500) return;
      lastViolationTime = now;

      setLastReason(reason);
      setViolations((prev) => {
        const next = prev + 1;
        if (next >= MAX_VIOLATIONS) {
          setIsLocked(true);
        }
        return next;
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordViolation("Boshqa tabga o‘tdingiz");
      }
    };

    const handleBlur = () => {
      recordViolation("Boshqa oynaga o‘tdingiz");
    };

    const handlePageHide = () => {
      recordViolation("Sahifani tark etdingiz");
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleBlur);
    window.addEventListener("pagehide", handlePageHide);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [activePassage, isLocked, summary, submitting]);

  const autoList = useMemo(
    () => (activePassage ? activePassage.questions.filter((q) => q.gradedBy !== "ai") : []),
    [activePassage]
  );

  const aiList = useMemo(
    () => (activePassage ? activePassage.questions.filter((q) => q.gradedBy === "ai") : []),
    [activePassage]
  );

  const resetGuard = () => {
    setViolations(0);
    setIsLocked(false);
    setLastReason("");
  };

  const openPassage = (id) => {
    setSelectedId(id);
    setAutoAnswers({});
    setAiAnswers({});
    setErrorMsg("");
    setSummary(null);
    resetGuard();
  };

  const handleSubmitReading = async (e) => {
    e.preventDefault();
    if (!activePassage) return;
    setErrorMsg("");

    const unansweredAuto = autoList.filter(
      (q) => typeof autoAnswers[q.id] !== "number"
    );
    if (unansweredAuto.length > 0) {
      setErrorMsg(
        `Iltimos, barcha ${autoList.length} ta test savolini belgilang (qolgani: ${unansweredAuto.length} ta).`
      );
      return;
    }

    const emptyAi = aiList.filter(
      (q) => !String(aiAnswers[q.id] || "").trim()
    );
    if (emptyAi.length > 0) {
      setErrorMsg(
        `Iltimos, barcha ${aiList.length} ta yozma savolga javob yozing (bo‘sh qolgani: ${emptyAi.length} ta).`
      );
      return;
    }

    setSubmitting(true);
    try {
      let correctAutoCount = 0;
      autoList.forEach((q) => {
        const chosenIdx = autoAnswers[q.id];
        const chosenText = q.options[chosenIdx];
        const isCorrect =
          chosenIdx === q.correctIndex ||
          (q.correctAnswer && chosenText === q.correctAnswer);
        if (isCorrect) correctAutoCount += 1;
      });

      const autoScorePercent =
        autoList.length > 0 ? (correctAutoCount / autoList.length) * 100 : 0;

      const aiResults = [];
      for (const q of aiList) {
        const studentReply = String(aiAnswers[q.id] || "").trim();
        let itemScore = 15;
        let itemFeedback = "AI tomonidan tekshirildi.";

        try {
          const res = await fetch(`${API_URL}/api/reading/grade`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              passage: activePassage.passage,
              question: q.question,
              sampleAnswer: q.sampleAnswer || "",
              studentAnswer: studentReply,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.ok !== false) {
            const raw = Number(data?.scorePercent ?? data?.score ?? 15);
            itemScore = Number.isFinite(raw)
              ? Math.max(0, Math.min(100, Math.round(raw)))
              : 15;
            itemFeedback = data?.feedback || itemFeedback;
          }
        } catch {
          itemScore = 15;
          itemFeedback = "AI tekshiruvida vaqtinchalik uzilish bo‘ldi.";
        }

        aiResults.push({
          number: q.number,
          scorePercent: itemScore,
          feedback: itemFeedback,
        });
      }

      const aiAvgPercent =
        aiResults.length > 0
          ? aiResults.reduce((acc, r) => acc + r.scorePercent, 0) / aiResults.length
          : 0;

      const totalQuestionsCount = autoList.length + aiList.length;
      const finalScore = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            (autoScorePercent * autoList.length + aiAvgPercent * aiList.length) /
              Math.max(1, totalQuestionsCount)
          )
        )
      );

      const detailErrors = aiResults
        .filter((r) => r.scorePercent < 60)
        .map((r) => `${r.number}-savol (${r.scorePercent}%): ${r.feedback}`);

      const feedbackText =
        `Dastur tekshirgan test: ${correctAutoCount}/${autoList.length} to‘g‘ri (${Math.round(
          autoScorePercent
        )}%). ` +
        `AI tekshirgan yozma savollar o‘rtachasi: ${Math.round(aiAvgPercent)}%.`;

      setSummary({
        scorePercent: finalScore,
        level: activePassage.level || "B2–C1",
        feedback: feedbackText,
        errors: detailErrors,
      });

      if (typeof addResult === "function") {
        const todayStr = new Date().toISOString().slice(0, 10);
        addResult({
          id: `reading-${Date.now()}`,
          section: "Reading",
          skill: "reading",
          score: finalScore,
          date: todayStr,
          level: activePassage.level || "B2–C1",
          meta: `${activePassage.title} • Test ${correctAutoCount}/${autoList.length} • AI ${Math.round(
            aiAvgPercent
          )}%`,
        });
      }
    } catch (err) {
      setErrorMsg(err.message || "Natijani hisoblashda xatolik yuz berdi.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!activePassage) {
    return (
      <div className="w-full max-w-[1380px] mx-auto px-5 sm:px-7 py-6 space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
            Reading bo‘limi • {allPassages.length} ta matn
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            O‘qish uchun matnni tanlang
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Hikoyani tanlang — 10 ta test savolini dastur tekshiradi, 5 ta yozma savolni AI baholaydi va natija grafikaga yuboriladi.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {allPassages.map((item, idx) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-500">
                    {item.orderLabel || `${idx + 1}-hikoya`}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                    {item.level}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {item.title}
                </h3>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                  {item.passage || "Matn mavjud."}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  10 ta test • 5 ta yozma savol
                </span>
                <button
                  type="button"
                  onClick={() => openPassage(item.id)}
                  className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs transition"
                >
                  O‘qish
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isLocked) {
    return (
      <div className="w-full max-w-xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-6 shadow-sm text-center space-y-4">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400">
            Nazorat qoidasi buzildi ({violations}/{MAX_VIOLATIONS})
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Reading testi bloklandi
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Sabab: <strong>{lastReason || "Oynadan chiqildi"}</strong>. Test davomida
            boshqa tab, oyna yoki dasturga {MAX_VIOLATIONS} marta o‘tish aniqlangani
            uchun sessiya vaqtincha bloklandi.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setAutoAnswers({});
                setAiAnswers({});
                setSummary(null);
                setErrorMsg("");
                resetGuard();
              }}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
            >
              Testni qaytadan boshlash
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                resetGuard();
              }}
              className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold transition"
            >
              Matnlar ro‘yxatiga qaytish
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setSelectedId(null);
            resetGuard();
          }}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          ← Matnlar ro‘yxatiga qaytish
        </button>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-amber-500/15 text-amber-500">
          {activePassage.level} • {autoList.length + aiList.length} ta savol
        </span>
      </div>

      {violations > 0 && !summary && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs sm:text-sm text-amber-800 dark:text-amber-300">
          <strong>Diqqat ({violations}/{MAX_VIOLATIONS}):</strong> {lastReason}. Test
          vaqtida boshqa tab yoki oynaga yana {MAX_VIOLATIONS - violations} marta o‘tsangiz,
          test bloklanadi.
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-3">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          {activePassage.title}
        </h2>
        <div className="text-sm leading-7 text-slate-700 dark:text-slate-300 whitespace-pre-line">
          {activePassage.passage ||
            "Ushbu matn hali kiritilmagan. Admin paneldan matn qo‘shishingiz mumkin."}
        </div>
      </div>

      <form onSubmit={handleSubmitReading} className="space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-emerald-500">
            1. Test savollari ({autoList.length} ta — dastur tekshiradi)
          </h3>

          {autoList.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {idx + 1}. {q.question}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const checked = autoAnswers[q.id] === optIdx;
                  return (
                    <label
                      key={optIdx}
                      className={`flex items-center gap-2.5 px-3.5 py-2 rounded-xl border text-xs sm:text-sm cursor-pointer transition ${
                        checked
                          ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium"
                          : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`reading-auto-${q.id}`}
                        checked={checked}
                        onChange={() =>
                          setAutoAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                        }
                        className="accent-blue-600"
                      />
                      <span>{opt}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-purple-500">
            2. Yozma savollar ({aiList.length} ta — AI tekshiradi)
          </h3>

          {aiList.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {idx + 1}. {q.question}
              </p>
              <textarea
                rows={3}
                value={aiAnswers[q.id] || ""}
                onChange={(e) =>
                  setAiAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                }
                placeholder="Javobingizni yozing..."
                className="w-full rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          ))}
        </div>

        {errorMsg && (
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition"
        >
          {submitting ? "Tekshirilmoqda..." : "Testni yakunlash va tekshirish"}
        </button>
      </form>

      {summary && (
        <ResultCard
          title={`Reading natijasi (${summary.level})`}
          score={`${summary.scorePercent}%`}
          feedback={summary.feedback}
          errors={summary.errors}
        />
      )}
    </div>
  );
}