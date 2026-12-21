import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "../context/AppContext";
import ResultCard from "../components/ResultCard";
import { API_URL } from "../config";


const SPEAKING_STEPS = [
  {
    type: "question",
    badge: "Savol 1 / 4",
    shortLabel: "1-savol",
    prompt:
      "What do you usually like to do with your friends or family on the weekend, and why?",
  },
  {
    type: "question",
    badge: "Savol 2 / 4",
    shortLabel: "2-savol",
    prompt:
      "Describe a challenge you faced in your studies or daily life and how you solved it.",
  },
  {
    type: "question",
    badge: "Savol 3 / 4",
    shortLabel: "3-savol",
    prompt:
      "Do you prefer studying alone or in a group? Explain your reasons with examples.",
  },
  {
    type: "question",
    badge: "Savol 4 / 4",
    shortLabel: "4-savol",
    prompt:
      "How has technology changed the way students learn and communicate today?",
  },
  {
    type: "topic",
    badge: "Asosiy mavzu",
    shortLabel: "Asosiy mavzu",
    prompt:
      "Main Topic: Talk about a skill or habit that helps students succeed in the future. Explain what it is, how people develop it, and why it matters.",
  },
];

const TOTAL_STEPS = SPEAKING_STEPS.length;
const WAVE_BAR_COUNT = 40;
const PROMPT_READ_DELAY_MS = 250;

function formatDuration(seconds) {
  const safeSec =
    Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function normalizeErrorItem(errItem) {
  if (typeof errItem === "string") {
    return errItem.trim();
  }
  if (errItem && typeof errItem === "object") {
    const mistake =
      typeof errItem.mistake === "string"
        ? errItem.mistake.trim()
        : typeof errItem.error === "string"
        ? errItem.error.trim()
        : "";
    const correction =
      typeof errItem.correction === "string"
        ? errItem.correction.trim()
        : typeof errItem.fix === "string"
        ? errItem.fix.trim()
        : "";

    if (mistake && correction) {
      return `${mistake} → ${correction}`;
    }
    if (mistake) return mistake;
    if (correction) return correction;
    return JSON.stringify(errItem);
  }
  return "";
}

function normalizeErrorsList(rawErrors) {
  if (!Array.isArray(rawErrors)) return [];
  return rawErrors.map(normalizeErrorItem).filter(Boolean);
}

function VoiceWave({ stream }) {
  const barsRef = useRef([]);

  useEffect(() => {
    const bars = barsRef.current;
    const levels = new Array(WAVE_BAR_COUNT).fill(0);
    const paint = () =>
      bars.forEach((bar, i) => {
        if (bar) bar.style.height = `${6 + levels[i] * 74}px`;
      });
    paint();

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!stream || !AudioCtx) return;

    const ctx = new AudioCtx();
    ctx.resume().catch(() => {});
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    const source = ctx.createMediaStreamSource(stream);
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);

    let frame;
    let lastPush = 0;
    let peak = 0;

    const tick = (now) => {
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (const v of samples) sum += ((v - 128) / 128) ** 2;
      const db = 20 * Math.log10(Math.sqrt(sum / samples.length) || 0.0001);
      const level = Math.min(1, Math.max(0, (db + 50) / 40));
      peak = Math.max(peak, level);

      if (now - lastPush > 60) {
        levels.push(peak ** 1.4);
        levels.shift();
        paint();
        peak = 0;
        lastPush = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      ctx.close().catch(() => {});
    };
  }, [stream]);

  return (
    <div
      aria-hidden="true"
      className="flex h-24 w-full items-center justify-center gap-[3px]"
    >
      {Array.from({ length: WAVE_BAR_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => (barsRef.current[i] = el)}
          style={{ height: "6px" }}
          className={`flex-1 max-w-2 rounded-full transition-[height] duration-75 ${
            stream ? "bg-sky-500" : "bg-slate-300 dark:bg-slate-700"
          }`}
        />
      ))}
    </div>
  );
}

function CustomAudioPlayer({ src, fallbackDuration = 0 }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(fallbackDuration || 0);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(fallbackDuration || 0);
  }, [src, fallbackDuration]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  };

  const handleSeek = (e) => {
    const el = audioRef.current;
    if (!el) return;
    const nextTime = Number(e.target.value);
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const effectiveDuration =
    Number.isFinite(duration) && duration > 0
      ? duration
      : fallbackDuration || 0;
  const progressPercent =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100))
      : 0;

  return (
    <div className="w-full rounded-xl bg-amber-50/80 dark:bg-slate-900/90 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2.5 flex items-center gap-3">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime || 0);
        }}
      />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "To‘xtatish" : "Ijro etish"}
        className="w-9 h-9 rounded-full bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-sm transition shrink-0"
      >
        {playing ? (
          <span className="flex items-center gap-0.5">
            <span className="w-1 h-3.5 bg-white rounded-sm" />
            <span className="w-1 h-3.5 bg-white rounded-sm" />
          </span>
        ) : (
          <span className="ml-0.5 w-0 h-0 border-y-[6px] border-y-transparent border-l-[10px] border-l-white" />
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="relative h-2 w-full rounded-full bg-amber-200/80 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-sky-500 transition-all duration-150"
            style={{ width: `${progressPercent}%` }}
          />
          <input
            type="range"
            min={0}
            max={effectiveDuration || 1}
            step={0.1}
            value={Math.min(currentTime, effectiveDuration || 1)}
            onChange={handleSeek}
            aria-label="Audio vaqti"
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400 tabular-nums">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(effectiveDuration)}</span>
        </div>
      </div>
    </div>
  );
}

export default function Speaking() {
  const appContext = useApp();
  const { user } = appContext;
  const addResult =
    appContext.addResult || appContext.addProgressEntry || appContext.recordResult;

  const [stepIndex, setStepIndex] = useState(0);
  const [prompt, setPrompt] = useState(SPEAKING_STEPS[0].prompt);
  const [loadingPrompt, setLoadingPrompt] = useState(false);
  const [isPromptReady, setIsPromptReady] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [liveStream, setLiveStream] = useState(null);
  const [recordedAudios, setRecordedAudios] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [evaluation, setEvaluation] = useState(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const autoAdvanceTimerRef = useRef(null);
  const promptReadyTimerRef = useRef(null);
  const recordStartRef = useRef(0);
  const stepIndexRef = useRef(0);
  const audiosRef = useRef([]);
  const discardRef = useRef(false);
  const promptCacheRef = useRef({});
  const promptRequestRef = useRef(0);

  const currentStep = SPEAKING_STEPS[stepIndex] || SPEAKING_STEPS[0];
  const completedAllSteps = recordedAudios.length >= TOTAL_STEPS;
  const micLocked =
    submitting || loadingPrompt || (!isRecording && !isPromptReady);

  useEffect(() => {
    stepIndexRef.current = stepIndex;
  }, [stepIndex]);

  useEffect(() => {
    audiosRef.current = recordedAudios;
  }, [recordedAudios]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current) {
      clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const clearPromptReadyTimer = useCallback(() => {
    if (promptReadyTimerRef.current) {
      clearTimeout(promptReadyTimerRef.current);
      promptReadyTimerRef.current = null;
    }
  }, []);

  const armPromptReady = useCallback(() => {
    clearPromptReadyTimer();
    setIsPromptReady(false);
    promptReadyTimerRef.current = setTimeout(() => {
      setIsPromptReady(true);
    }, PROMPT_READ_DELAY_MS);
  }, [clearPromptReadyTimer]);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const loadPrompt = useCallback(
    async (idx) => {
      const step = SPEAKING_STEPS[idx] || SPEAKING_STEPS[0];
      // Savolga qaytganda o‘sha savolning o‘zi chiqadi va qayta yuklanmaydi
      const request = ++promptRequestRef.current;
      const cached = promptCacheRef.current[idx];
      setIsPromptReady(false);
      setError("");
      setPrompt(cached || step.prompt);
      setLoadingPrompt(!cached);
      if (cached) {
        armPromptReady();
        return;
      }

      try {
        const res = await fetch(`${API_URL}/api/speaking/prompt`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionNumber: idx + 1,
            totalQuestions: 4,
            hasMainTopic: true,
            stepType: step.type,
            level: user?.grade
              ? `${user.grade} / CEFR B1`
              : "CEFR B1 / IELTS Band 5.5",
          }),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json().catch(() => ({}));
        if (typeof data?.prompt === "string" && data.prompt.trim()) {
          if (promptRequestRef.current !== request) return;
          promptCacheRef.current[idx] = data.prompt.trim();
          setPrompt(data.prompt.trim());
        }
      } catch {
        // zaxira savol allaqachon ko‘rsatilgan
      } finally {
        if (promptRequestRef.current === request) {
          // o‘quvchi ko‘rgan savol saqlanadi
          promptCacheRef.current[idx] ||= step.prompt;
          setLoadingPrompt(false);
          armPromptReady();
        }
      }
    },
    [user?.grade, armPromptReady]
  );

  useEffect(() => {
    loadPrompt(stepIndex);
  }, [stepIndex, loadPrompt]);

  const stopRecording = useCallback(() => {
    clearTimer();
    setLiveStream(null);
    setIsRecording(false);
    try {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        mediaRecorderRef.current.stop();
      } else {
        stopStreamTracks();
      }
    } catch {
      stopStreamTracks();
    }
  }, [clearTimer, stopStreamTracks]);

  useEffect(() => {
    return () => {
      clearTimer();
      clearAutoAdvance();
      clearPromptReadyTimer();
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
      stopStreamTracks();
      audiosRef.current.forEach((item) => {
        if (item.url) {
          try {
            URL.revokeObjectURL(item.url);
          } catch {
            // ignore
          }
        }
      });
    };
  }, [clearTimer, clearAutoAdvance, clearPromptReadyTimer, stopStreamTracks]);

  const handleToggleRecording = async () => {
    setError("");
    clearAutoAdvance();

    if (!isRecording && micLocked) {
      return;
    }

    if (isRecording) {
      stopRecording();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          autoGainControl: false,
          echoCancellation: true,
          noiseSuppression: true,
        },
      });
      discardRef.current = false;
      streamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "";

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      const recordedStepIdx = stepIndexRef.current;
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordingSec(0);

      timerRef.current = setInterval(() => {
        const elapsed = Math.max(
          1,
          Math.floor((Date.now() - recordStartRef.current) / 1000)
        );
        setRecordingSec(elapsed);
      }, 500);

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (discardRef.current) {
          stopStreamTracks();
          setRecordingSec(0);
          return;
        }

        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blobType =
          recorder.mimeType || audioChunksRef.current[0]?.type || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: blobType });
        const url = URL.createObjectURL(blob);
        const stepSnapshot = SPEAKING_STEPS[recordedStepIdx] || SPEAKING_STEPS[0];

        setRecordedAudios((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            stepIndex: recordedStepIdx,
            label: stepSnapshot.shortLabel,
            promptText:
              promptCacheRef.current[recordedStepIdx] || stepSnapshot.prompt,
            url,
            blob,
            durationSec: elapsedSec,
            aiNote: "",
          },
        ]);

        stopStreamTracks();
        setRecordingSec(0);

        if (blob.size > 0 && recordedStepIdx < TOTAL_STEPS - 1) {
          autoAdvanceTimerRef.current = setTimeout(() => {
            if (!discardRef.current && stepIndexRef.current === recordedStepIdx) {
              setStepIndex(recordedStepIdx + 1);
            }
          }, 300);
        }
      };

      recorder.start();
      setLiveStream(stream);
      setIsRecording(true);
    } catch {
      clearTimer();
      stopStreamTracks();
      setError(
        "Mikrofonga ruxsat berilmadi yoki mikrofon topilmadi. Brauzer sozlamalaridan mikrofonni yoqing."
      );
    }
  };

  const handleDeleteAudio = (id) => {
    setEvaluation(null);
    setError("");
    setRecordedAudios((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.url) {
        setTimeout(() => {
          try {
            URL.revokeObjectURL(target.url);
          } catch {
            // ignore
          }
        }, 0);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleEvaluateSpeaking = async (e) => {
    e.preventDefault();
    setError("");
    clearAutoAdvance();

    if (isRecording) {
      stopRecording();
      setError(
        "Audio yozish to‘xtatildi. Endi yozilgan audioni tekshirib, qaytadan bosing."
      );
      return;
    }

    if (recordedAudios.length < TOTAL_STEPS) {
      setError(
        `AI tekshiruv faqat 5 ta bosqich (4 ta savol + 1 ta asosiy mavzu) to‘liq yozilgach ishlaydi. Hozir: ${recordedAudios.length} / ${TOTAL_STEPS}.`
      );
      return;
    }

    setSubmitting(true);
    const latestAudio = recordedAudios[recordedAudios.length - 1];

    try {
      const formData = new FormData();
      formData.append("prompt", latestAudio.promptText || prompt);
      formData.append("stepType", currentStep.type);
      formData.append(
        "questionNumber",
        String((latestAudio.stepIndex ?? stepIndex) + 1)
      );
      formData.append("totalQuestions", "4");
      formData.append(
        "audio",
        latestAudio.blob,
        `speaking-audio-${recordedAudios.length}.webm`
      );

      // Har bir audioga o‘z savoli: server hammasini baholaydi
      formData.append(
        "prompts",
        JSON.stringify(recordedAudios.map((item) => item.promptText))
      );

      recordedAudios.forEach((item, index) => {
        formData.append(
          "audios",
          item.blob,
          `speaking-audio-${index + 1}.webm`
        );
      });

      const res = await fetch(`${API_URL}/api/ai/speaking`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const data = await res.json().catch(() => ({}));
      const rawScore = Number(data?.scorePercent ?? data?.score);
      const scorePercent = Number.isFinite(rawScore)
        ? Math.max(0, Math.min(100, Math.round(rawScore)))
        : 0;

      const feedbackMsg =
        typeof data?.feedback === "string" && data.feedback.trim()
          ? data.feedback.trim()
          : "Yozilgan audiolar AI tahlilga yuborildi va baholandi.";

      const safeErrors = normalizeErrorsList(data?.errors);

      const resultPayload = {
        scorePercent,
        bandOrLevel:
          typeof data?.bandOrLevel === "string" && data.bandOrLevel.trim()
            ? data.bandOrLevel.trim()
            : "Baholandi",
        feedback: feedbackMsg,
        errors: safeErrors,
      };

      setRecordedAudios((prev) =>
        prev.map((item) =>
          item.id === latestAudio.id
            ? { ...item, aiNote: `${scorePercent}% • ${feedbackMsg}` }
            : item
        )
      );

      setEvaluation(resultPayload);

      if (typeof addResult === "function") {
        const todayStr = new Date().toISOString().slice(0, 10);
        addResult({
          id: `speaking-${Date.now()}`,
          section: "Speaking",
          skill: "speaking",
          score: scorePercent,
          date: todayStr,
          level: resultPayload.bandOrLevel,
          meta: `${recordedAudios.length} / ${TOTAL_STEPS} bosqich`,
        });
      }
    } catch {
      setEvaluation(null);
      setError(
        `Backend server (${API_URL}) javob bermadi. Server yoniqligini va /api/ai/speaking endpointi ishlayotganini tekshiring.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseSession = () => {
    if (
      recordedAudios.length > 0 &&
      !window.confirm("Barcha audiolar o‘chiriladi. Davom etasizmi?")
    ) {
      return;
    }
    clearAutoAdvance();
    discardRef.current = true;
    stopRecording();
    recordedAudios.forEach((item) => {
      if (item.url) {
        try {
          URL.revokeObjectURL(item.url);
        } catch {
          // ignore
        }
      }
    });
    setRecordedAudios([]);
    promptCacheRef.current = {};
    setEvaluation(null);
    setError("");
    setStepIndex(0);
  };

  const card =
    "rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6";

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-5 sm:px-7 sm:py-6">
      <section className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-sky-600 dark:text-sky-400">
            {currentStep.badge}
          </p>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {Math.min(recordedAudios.length + 1, TOTAL_STEPS)} / {TOTAL_STEPS}
          </span>
        </div>

        <h2 className="text-lg font-semibold leading-relaxed text-slate-900 dark:text-slate-100 sm:text-2xl">
          {loadingPrompt ? "Savol yuklanmoqda..." : prompt}
        </h2>

        <div className="flex flex-col items-center gap-3 pt-2">
          <VoiceWave stream={liveStream} />

          <p
            className={`text-3xl font-bold tabular-nums ${
              isRecording
                ? "text-sky-600 dark:text-sky-400"
                : "text-slate-400"
            }`}
          >
            {formatDuration(recordingSec)}
          </p>

          <button
            type="button"
            onClick={handleToggleRecording}
            disabled={micLocked}
            aria-label={
              isRecording ? "Yozishni to‘xtatish" : "Audio yozishni boshlash"
            }
            className={`flex h-20 w-20 items-center justify-center rounded-full text-white transition ${
              micLocked
                ? "bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed opacity-75 ring-4 ring-slate-200/50"
                : isRecording
                ? "bg-emerald-600 ring-8 ring-emerald-500/20 hover:bg-emerald-700 active:scale-95"
                : "bg-sky-600 ring-8 ring-sky-500/15 hover:bg-sky-700 active:scale-95"
            }`}
          >
            {isRecording ? (
              <span className="h-7 w-7 rounded-md bg-white" />
            ) : (
              <svg
                className="h-9 w-9"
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

          <p className="text-center text-sm text-slate-600 dark:text-slate-400">
            {loadingPrompt || (!isRecording && !isPromptReady)
              ? "Savol ekranda chiqmoqda, biroz kuting..."
              : isRecording
              ? "Gapiring. Tugatgach, to‘xtatish tugmasini bosing — keyingi savolga avtomatik o‘tadi"
              : "Javob berish uchun mikrofonni bosing"}
          </p>
        </div>
      </section>

      <form onSubmit={handleEvaluateSpeaking} className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Javoblaringiz ({recordedAudios.length} / {TOTAL_STEPS})
          </h3>
          {recordedAudios.length > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCloseSession}
              className="text-xs font-medium text-slate-500 underline underline-offset-4 hover:text-rose-600 disabled:opacity-40"
            >
              Tozalash
            </button>
          )}
        </div>

        {recordedAudios.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Yozgan audiolaringiz shu yerda saqlanib turadi. Keyingi savolga
            o‘tganda ham o‘chmaydi.
          </p>
        ) : (
          <ul className="space-y-3">
            {recordedAudios.map((item, idx) => (
              <li
                key={item.id}
                className="space-y-2 rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    #{idx + 1} • {item.label}
                  </span>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDeleteAudio(item.id)}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    O‘chirish
                  </button>
                </div>
                <CustomAudioPlayer
                  src={item.url}
                  fallbackDuration={item.durationSec}
                />
                {item.aiNote && (
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    <span className="font-semibold text-sky-600 dark:text-sky-400">
                      AI:
                    </span>{" "}
                    {item.aiNote}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}

        {error && (
          <p
            role="alert"
            className="text-center text-sm font-medium text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || isRecording || !completedAllSteps}
          className={`w-full rounded-xl px-5 py-3.5 text-sm font-semibold text-white transition ${
            completedAllSteps
              ? "bg-indigo-600 hover:bg-indigo-700 shadow-sm cursor-pointer"
              : "bg-slate-400 dark:bg-slate-700 cursor-not-allowed opacity-75"
          }`}
        >
          {submitting
            ? "AI tekshiruv o‘tkazilmoqda..."
            : completedAllSteps
            ? "AI tekshiruv"
            : `AI tekshiruv (${recordedAudios.length} / ${TOTAL_STEPS} bosqich tugallangan)`}
        </button>
      </form>

      {evaluation && (
        <ResultCard
          title={`Speaking natijasi (${evaluation.bandOrLevel})`}
          score={`${evaluation.scorePercent}%`}
          feedback={evaluation.feedback}
          errors={evaluation.errors}
        />
      )}
    </div>
  );
}