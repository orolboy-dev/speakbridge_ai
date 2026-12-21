import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../context/AppContext";
import * as listeningModule from "../data/listeningTests";
import ResultCard from "../components/ResultCard";

function normalizeListeningItem(item, index) {
  const title = String(item?.title || `${index + 1}-listening`).trim();
  const level = String(item?.level || "CEFR B1").trim();
  const maxPlays =
    typeof item?.maxPlays === "number" && item.maxPlays > 0 ? item.maxPlays : 2;
  const audioUrl = item?.audioUrl || item?.audio || "";
  const audioName = item?.audioName || "";

  const rawQuestions = Array.isArray(item?.questions) ? item.questions : [];
  const questions = rawQuestions.map((q, qIdx) => {
    const options = Array.isArray(q?.options) ? q.options : [];
    const correctAnswer =
      typeof q?.correctAnswer === "string" && q.correctAnswer.trim()
        ? q.correctAnswer.trim()
        : typeof q?.correctIndex === "number" && options[q.correctIndex]
        ? options[q.correctIndex]
        : options[0] || "";

    return {
      id: q?.id ?? `${index + 1}-q-${qIdx + 1}`,
      question: String(q?.question || `Question ${qIdx + 1}`).trim(),
      image: String(q?.image || "").trim(),
      options,
      correctAnswer,
    };
  });

  return {
    id: item?.id || `listening-${index + 1}`,
    orderLabel: `${index + 1}-listening`,
    title,
    level,
    maxPlays,
    audioUrl,
    audioName,
    questions,
  };
}

export default function Listening() {
  const appContext = useApp();
  const addResult =
    appContext.addResult || appContext.addProgressEntry || appContext.recordResult;

  const rawTests = useMemo(() => {
    if (Array.isArray(listeningModule.DEFAULT_LISTENING_TESTS)) {
      return listeningModule.DEFAULT_LISTENING_TESTS;
    }
    if (Array.isArray(listeningModule.listeningTests)) {
      return listeningModule.listeningTests;
    }
    if (Array.isArray(listeningModule.default)) {
      return listeningModule.default;
    }
    const found = Object.values(listeningModule).find((v) => Array.isArray(v));
    return found || [];
  }, []);

  const listeningList = useMemo(
    () => rawTests.map((item, idx) => normalizeListeningItem(item, idx)),
    [rawTests]
  );

  const [selectedId, setSelectedId] = useState(null);
  const [answers, setAnswers] = useState({});
  const [playCount, setPlayCount] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState(null);

  const audioRef = useRef(null);

  const activeItem = useMemo(
    () => listeningList.find((item) => item.id === selectedId) || null,
    [listeningList, selectedId]
  );

  const stopAudio = () => {
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
    } catch {
      // ignore
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const handleOpenItem = (id) => {
    stopAudio();
    setSelectedId(id);
    setAnswers({});
    setPlayCount(0);
    setError("");
    setEvaluation(null);
  };

  const handleBackToList = () => {
    stopAudio();
    setSelectedId(null);
    setAnswers({});
    setPlayCount(0);
    setError("");
    setEvaluation(null);
  };

  const handlePlayAudio = async () => {
    if (!activeItem) return;
    setError("");

    if (!activeItem.audioUrl) {
      setError("Bu mashq uchun audio fayl topilmadi.");
      return;
    }

    if (playCount >= activeItem.maxPlays) {
      setError(
        `Tinglash limiti (${activeItem.maxPlays} marta) tugadi. Savollarga javob bering.`
      );
      return;
    }

    try {
      if (!audioRef.current) {
        audioRef.current = new Audio(activeItem.audioUrl);
      } else if (audioRef.current.src !== activeItem.audioUrl) {
        audioRef.current.src = activeItem.audioUrl;
      }

      audioRef.current.currentTime = 0;
      audioRef.current.onended = () => setIsPlaying(false);
      audioRef.current.onerror = () => {
        setIsPlaying(false);
        setError("Audio faylni ijro etishda xatolik yuz berdi.");
      };

      setPlayCount((prev) => prev + 1);
      setIsPlaying(true);
      await audioRef.current.play();
    } catch {
      setIsPlaying(false);
      setError("Audioni boshlashda brauzer xatoligi yuz berdi.");
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!activeItem) return;
    setError("");

    const unanswered = activeItem.questions.filter(
      (q) => !answers[q.id] || !String(answers[q.id]).trim()
    );
    if (unanswered.length > 0) {
      setError(
        `Iltimos, barcha ${activeItem.questions.length} ta savolga javob bering (qolgani: ${unanswered.length} ta).`
      );
      return;
    }

    stopAudio();

    let correctCount = 0;
    const wrongDetails = [];

    activeItem.questions.forEach((q, idx) => {
      const userAns = String(answers[q.id] || "").trim();
      if (userAns === q.correctAnswer) {
        correctCount += 1;
      } else {
        wrongDetails.push(
          `${idx + 1}-savol: sizning javobingiz — "${userAns}" | To‘g‘ri javob — "${
            q.correctAnswer
          }"`
        );
      }
    });

    const totalCount = activeItem.questions.length;
    const scorePercent =
      totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

    const feedback = `${correctCount}/${totalCount} ta savol to‘g‘ri topildi (${scorePercent}%).`;

    setEvaluation({
      scorePercent,
      level: activeItem.level,
      feedback,
      errors: wrongDetails,
    });

    if (typeof addResult === "function") {
      const todayStr = new Date().toISOString().slice(0, 10);
      addResult({
        id: `listening-${Date.now()}`,
        section: "Listening",
        skill: "listening",
        score: scorePercent,
        date: todayStr,
        level: activeItem.level,
        meta: `${activeItem.title} • ${correctCount}/${totalCount} to‘g‘ri`,
      });
    }
  };

  if (!activeItem) {
    return (
      <div className="w-full max-w-[1380px] mx-auto px-5 sm:px-7 py-6 space-y-6">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
            Listening bo‘limi • {listeningList.length} ta mashq
          </span>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-2">
            Eshitish mashqini tanlang
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Qatorni bosing, ichiga kirib «Eshitish» tugmasini bosing, savollarga javob bering va foiz natijangizni oling.
          </p>
        </div>

        <div className="space-y-3">
          {listeningList.map((item) => (
            <div
              key={item.id}
              onClick={() => handleOpenItem(item.id)}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-5 py-4 shadow-sm flex items-center justify-between gap-4 cursor-pointer hover:border-blue-500/60 transition"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-blue-500">
                    {item.orderLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                    {item.level}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    • {item.questions.length} ta savol
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {item.title}
                </h3>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleOpenItem(item.id);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 transition"
              >
                Kirish →
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleBackToList}
          className="px-4 py-2 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
        >
          ← Ro‘yxatga qaytish
        </button>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-600/15 text-blue-500">
          {activeItem.level} • {activeItem.questions.length} ta savol
        </span>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {activeItem.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Tinglangan: {playCount} / {activeItem.maxPlays} marta
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePlayAudio}
              disabled={playCount >= activeItem.maxPlays && !isPlaying}
              className="px-5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white transition"
            >
              {isPlaying ? "🔊 Eshitilmoqda..." : "🔊 Eshitish"}
            </button>
            {isPlaying && (
              <button
                type="button"
                onClick={stopAudio}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 transition"
              >
                To‘xtatish
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-2">
          {activeItem.questions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 bg-slate-50/50 dark:bg-slate-950/40"
            >
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {idx + 1}. {q.question}
              </p>
              {q.image && (
                <img
                  src={q.image}
                  alt={`Question ${idx + 1}`}
                  className="max-h-56 rounded-xl object-contain border border-slate-200 dark:border-slate-800"
                />
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt, optIdx) => {
                  const checked = answers[q.id] === opt;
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
                        name={`listen-q-${q.id}`}
                        checked={checked}
                        onChange={() =>
                          setAnswers((prev) => ({ ...prev, [q.id]: opt }))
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

          {error && (
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
          >
            Javoblarni tekshirish
          </button>
        </form>
      </div>

      {evaluation && (
        <ResultCard
          title={`Listening natijasi (${evaluation.level})`}
          score={`${evaluation.scorePercent}%`}
          feedback={evaluation.feedback}
          errors={evaluation.errors}
        />
      )}
    </div>
  );
}
