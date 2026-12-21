import { useCallback, useEffect, useRef, useState } from "react";

const SPEAKING_STEPS = [
  {
    phase: "question",
    stepNumber: 1,
    badge: "Savol 1 / 4",
    shortLabel: "1-savol",
    prompt:
      "1-savol: Ingliz tilini o‘rganish sizga kundalik hayotda qanday yordam beradi?",
  },
  {
    phase: "question",
    stepNumber: 2,
    badge: "Savol 2 / 4",
    shortLabel: "2-savol",
    prompt:
      "2-savol: Bo‘sh vaqtingizni qanday o‘tkazishni yoqtirasiz va nima uchun?",
  },
  {
    phase: "question",
    stepNumber: 3,
    badge: "Savol 3 / 4",
    shortLabel: "3-savol",
    prompt:
      "3-savol: Siz uchun eng foydali odat qaysi va nima uchun?",
  },
  {
    phase: "question",
    stepNumber: 4,
    badge: "Savol 4 / 4",
    shortLabel: "4-savol",
    prompt:
      "4-savol: Yangi narsa o‘rganishda sizga nima ko‘proq yordam beradi?",
  },
  {
    phase: "topic",
    stepNumber: 1,
    badge: "Asosiy mavzu",
    shortLabel: "Asosiy mavzu",
    prompt:
      "Mavzu: Texnologiyalar va zamonaviy hayot. Bu mavzu haqida bilgan barcha fikrlaringiz, misollaringiz va xulosalaringizni gapiring.",
  },
];

const TOTAL_STEPS = SPEAKING_STEPS.length;

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function SpeakingSession({ onSendTurnAudio, onRequestSummary }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordings, setRecordings] = useState([]);
  const [aiFeedback, setAiFeedback] = useState("");
  const [finalSummary, setFinalSummary] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const startTimeRef = useRef(0);
  const recordingsRef = useRef([]);

  const currentStep = SPEAKING_STEPS[stepIndex] || SPEAKING_STEPS[0];

  useEffect(() => {
    recordingsRef.current = recordings;
  }, [recordings]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      clearTimer();
      try {
        if (
          mediaRecorderRef.current &&
          mediaRecorderRef.current.state !== "inactive"
        ) {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      stopStream();
      recordingsRef.current.forEach((item) => {
        if (item.audioUrl) URL.revokeObjectURL(item.audioUrl);
      });
    };
  }, [clearTimer, stopStream]);

  const handleAudioComplete = async (blob, durationSec) => {
    setIsProcessing(true);
    setErrorMsg("");

    const audioUrl = URL.createObjectURL(blob);
    const stepInfo = {
      phase: currentStep.phase,
      stepNumber: currentStep.stepNumber,
      shortLabel: currentStep.shortLabel,
      prompt: currentStep.prompt,
      durationSec,
    };

    const newItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ...stepInfo,
      audioUrl,
      blob,
    };

    const nextRecordings = [...recordingsRef.current, newItem];
    setRecordings(nextRecordings);

    try {
      let replyText = "";
      if (typeof onSendTurnAudio === "function") {
        replyText = await onSendTurnAudio(blob, stepInfo, nextRecordings);
      } else {
        replyText = "Audio javob qabul qilindi.";
      }

      setAiFeedback(replyText || "Audio javob qabul qilindi.");

      if (stepIndex < TOTAL_STEPS - 1) {
        setStepIndex((prev) => prev + 1);
      } else if (typeof onRequestSummary === "function") {
        const summary = await onRequestSummary(nextRecordings);
        if (summary) {
          setFinalSummary(summary);
        }
      }
    } catch (err) {
      console.error(err);
      setErrorMsg("Audioni yuborishda xatolik yuz berdi.");
    } finally {
      setIsProcessing(false);
    }
  };

  const startRecording = async () => {
    if (isRecording || isProcessing) return;

    setErrorMsg("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      startTimeRef.current = Date.now();
      setRecordingSec(0);

      timerRef.current = setInterval(() => {
        const elapsed = Math.max(
          1,
          Math.floor((Date.now() - startTimeRef.current) / 1000)
        );
        setRecordingSec(elapsed);
      }, 500);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        clearTimer();
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - startTimeRef.current) / 1000)
        );
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        stopStream();
        setRecordingSec(0);
        if (blob.size > 0) {
          handleAudioComplete(blob, durationSec);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error(err);
      setErrorMsg("Mikrofonga ruxsat berilmadi yoki qurilma topilmadi.");
    }
  };

  const stopRecording = () => {
    clearTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopStream();
    }
    setIsRecording(false);
  };

  const handleToggleMic = () => {
    if (isProcessing) return;
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  const handleDeleteAudio = (id) => {
    setRecordings((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.audioUrl) URL.revokeObjectURL(target.audioUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleRestart = () => {
    stopRecording();
    recordings.forEach((item) => {
      if (item.audioUrl) URL.revokeObjectURL(item.audioUrl);
    });
    setStepIndex(0);
    setIsRecording(false);
    setRecordingSec(0);
    setIsProcessing(false);
    setRecordings([]);
    setAiFeedback("");
    setFinalSummary("");
    setErrorMsg("");
  };

  return (
    <div className="w-full max-w-[1380px] mx-auto px-4 sm:px-7 py-5 sm:py-6 space-y-5">
      {/* Bosqichlar paneli */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {SPEAKING_STEPS.map((step, idx) => {
            const active = idx === stepIndex;
            const recordedCount = recordings.filter(
              (r) => r.shortLabel === step.shortLabel
            ).length;
            return (
              <button
                key={step.shortLabel}
                type="button"
                disabled={isRecording || isProcessing}
                onClick={() => {
                  setErrorMsg("");
                  setStepIndex(idx);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                  active
                    ? "bg-sky-600 text-white border-sky-600 shadow-sm"
                    : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
                } disabled:opacity-50`}
              >
                {step.shortLabel} {recordedCount > 0 ? `(${recordedCount})` : ""}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition"
        >
          Qayta boshlash
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900 text-sm">
          {errorMsg}
        </div>
      )}

      {/* Telefonda tepadan pastga, kompyuterda ikki ustunli keng joylashuv */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 1. KO'K RAMKA: Savol / Mavzu */}
        <div className="lg:col-span-5 rounded-2xl border-2 border-sky-400/85 dark:border-sky-500/75 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400">
              {currentStep.badge}
            </span>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {stepIndex + 1} / {TOTAL_STEPS}
            </span>
          </div>

          <p className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            {currentStep.phase === "question" ? "Savol" : "Asosiy mavzu"}
          </p>

          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
            {currentStep.prompt}
          </h2>

          {aiFeedback && (
            <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-900/50 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <span className="font-semibold text-sky-700 dark:text-sky-300">
                AI javobi:{" "}
              </span>
              {aiFeedback}
            </div>
          )}
        </div>

        {/* 2. SARIQ RAMKA: Audios */}
        <div className="lg:col-span-7 rounded-2xl border-2 border-amber-400/90 dark:border-amber-400/75 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-amber-200/70 dark:border-amber-900/50 pb-3">
            <h3 className="text-base sm:text-lg font-bold text-amber-500 dark:text-amber-400">
              Audios ({recordings.length})
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Yozgan audiolarinizi eshitib ko‘ring
            </span>
          </div>

          {recordings.length === 0 ? (
            <div className="rounded-xl border border-dashed border-amber-300/80 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/15 p-5 text-center">
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Hali audio yozilmagan. Pastdagi qizil mikrofon tugmasini bosib gapiring.
              </p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
              {recordings.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-amber-300/60 dark:border-amber-800/50 bg-amber-50/30 dark:bg-slate-950/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center justify-between sm:justify-start gap-2 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      <span>
                        #{idx + 1} • {item.shortLabel}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {formatDuration(item.durationSec || 0)}
                      </span>
                    </div>
                    <audio controls src={item.audioUrl} className="w-full h-9" />
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteAudio(item.id)}
                    className="self-end sm:self-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition shrink-0"
                  >
                    O‘chirish
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 3. PASTKI QISM: To'lqin + Qizil mikrofon tugmasi */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="w-full flex items-center justify-center gap-1.5 h-12 px-4 rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/70 dark:border-sky-900/50">
          {Array.from({ length: 24 }, (_, idx) => {
            const heights = [
              "h-3", "h-6", "h-4", "h-8", "h-5", "h-9", "h-4", "h-7",
              "h-3", "h-8", "h-6", "h-9", "h-5", "h-7", "h-4", "h-8",
              "h-6", "h-9", "h-4", "h-7", "h-5", "h-8", "h-4", "h-3",
            ];
            return (
              <span
                key={idx}
                className={`w-1.5 sm:w-2 rounded-full transition-all duration-200 ${
                  heights[idx % heights.length]
                } ${
                  isRecording
                    ? "bg-sky-500 animate-pulse"
                    : "bg-sky-300/70 dark:bg-sky-700/60"
                }`}
              />
            );
          })}
          <span className="ml-3 text-xs font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
            {isProcessing
              ? "AI ga yuborilmoqda..."
              : isRecording
              ? `Yozilmoqda: ${formatDuration(recordingSec)}`
              : "Audio tayyor"}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center gap-2.5">
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleToggleMic}
            aria-label={isRecording ? "Yozishni to‘xtatish" : "Audio yozishni boshlash"}
            className={`w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center text-white shadow-lg transition-transform active:scale-95 disabled:opacity-50 ${
              isRecording
                ? "bg-red-600 hover:bg-red-700 ring-4 ring-red-400/40 scale-105"
                : "bg-rose-500 hover:bg-rose-600 ring-4 ring-rose-300/40 dark:ring-rose-900/40"
            }`}
          >
            {isRecording ? (
              <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-md bg-white" />
            ) : (
              <svg
                className="w-8 h-8 sm:w-9 sm:h-9"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                />
              </svg>
            )}
          </button>

          <p className="text-xs font-medium text-slate-600 dark:text-slate-400 text-center">
            {isProcessing
              ? "Audio AI ga yuborilmoqda..."
              : isRecording
              ? "Yozish ketyapti — to‘xtatish va AI ga yuborish uchun mikrofonni yana bosing"
              : "Gapirish uchun qizil mikrofonni bosing"}
          </p>
        </div>
      </div>

      {finalSummary && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
          <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            AI Yakuniy Xulosasi
          </h3>
          <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700 dark:text-slate-300">
            {finalSummary}
          </p>
        </div>
      )}
    </div>
  );
}