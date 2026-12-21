import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import ThemeToggle from "../components/ThemeToggle";
import { API_URL } from "../config";


const AUTO_QUESTIONS_COUNT = 10; // Dastur tekshiradigan 10 ta test savoli
const AI_QUESTIONS_COUNT = 5;   // AI tekshiradigan 5 ta yozma savol
const MIN_QUESTIONS = AUTO_QUESTIONS_COUNT + AI_QUESTIONS_COUNT; // 15 ta
const MAX_QUESTIONS = 30;

const createAutoQuestion = (num) => ({
  id: `auto-${Date.now()}-${num}`,
  type: "auto",
  question: "",
  imageData: "",
  imageName: "",
  options: ["", "", "", ""],
  correctIndex: 0,
});

const createAiQuestion = (num) => ({
  id: `ai-${Date.now()}-${num}`,
  type: "ai",
  question: "",
  sampleAnswer: "",
});

const createInitialQuestions = () => [
  ...Array.from({ length: AUTO_QUESTIONS_COUNT }, (_, i) => createAutoQuestion(i + 1)),
  ...Array.from({ length: AI_QUESTIONS_COUNT }, (_, i) => createAiQuestion(i + 1)),
];

const normalizeStudent = (item, idx) => {
  const name =
    item.name ||
    item.fullName ||
    item.fullname ||
    `Foydalanuvchi #${idx + 1}`;
  const grade = item.grade || item.className || item.sinf || item.level || "";
  const username = item.username || item.login || item.email || "—";
  const lastSeen =
    item.lastSeen ||
    item.lastLogin ||
    item.last_login ||
    item.updatedAt ||
    "";
  const loggedIn = Boolean(
    item.loggedIn ??
      item.isLoggedIn ??
      item.isActive ??
      item.active ??
      lastSeen
  );

  return {
    id: item.id || item._id || item.uid || `student-${idx}`,
    name,
    grade,
    username,
    loggedIn,
    lastSeen,
  };
};

export default function AdminPanel() {
  const appContext = useApp();
  const { addListeningTest, logout } = appContext;
  const addReadingTest = appContext.addReadingTest;
  const navigate = useNavigate();

  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState("");

  const [activeTab, setActiveTab] = useState("attendance");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Faqat 2 ta bo'lim: "listening" | "reading"
  const [category, setCategory] = useState("listening");
  const [title, setTitle] = useState("");
  const [level, setLevel] = useState("CEFR B1 / IELTS Band 5.5");
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  // Listening audio
  const [audioData, setAudioData] = useState("");
  const [audioFileName, setAudioFileName] = useState("");

  // Reading matni (passage)
  const [passage, setPassage] = useState("");

  // Umumiy savollar ro'yxati: kamida 15 ta (10 ta auto test + 5 ta AI yozma)
  const [questions, setQuestions] = useState(createInitialQuestions);

  useEffect(() => {
    let ignore = false;

    async function loadRegisteredStudents() {
      try {
        setStudentsLoading(true);
        setStudentsError("");

        const token = localStorage.getItem("sb_token");

        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const candidatePaths = ["/api/users", "/api/students", "/api/auth/users"];
        let response = null;
        let lastStatus = null;

        for (const path of candidatePaths) {
          const res = await fetch(`${API_URL}${path}`, { headers });
          lastStatus = res.status;
          if (res.ok) {
            response = res;
            break;
          }
          if (res.status !== 404) {
            throw new Error(`Backend xatosi (${res.status})`);
          }
        }

        if (!response) {
          throw new Error(
            `Foydalanuvchilar ro'yxati endpointi topilmadi (${lastStatus || "404"})`
          );
        }

        const data = await response.json();
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data.users)
          ? data.users
          : Array.isArray(data.students)
          ? data.students
          : Array.isArray(data.data)
          ? data.data
          : [];

        if (!ignore) {
          setStudents(rawList.map(normalizeStudent));
        }
      } catch (err) {
        if (!ignore) {
          setStudentsError(
            err.message || "Ro'yxatdan o'tgan foydalanuvchilarni yuklab bo'lmadi"
          );
        }
      } finally {
        if (!ignore) {
          setStudentsLoading(false);
        }
      }
    }

    loadRegisteredStudents();
    return () => {
      ignore = true;
    };
  }, []);

  const filteredStudents = students.filter((s) => {
    const q = search.toLowerCase();
    const matchesQuery =
      s.name.toLowerCase().includes(q) ||
      (s.grade || "").toLowerCase().includes(q) ||
      (s.username || "").toLowerCase().includes(q);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && s.loggedIn) ||
      (statusFilter === "inactive" && !s.loggedIn);
    return matchesQuery && matchesStatus;
  });

  const handleAudioUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAudioFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      setAudioData(typeof reader.result === "string" ? reader.result : "");
    };
    reader.readAsDataURL(file);
  };

  const handleQuestionImageUpload = (qIndex, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      setQuestions((prev) =>
        prev.map((q, idx) =>
          idx === qIndex ? { ...q, imageData: result, imageName: file.name } : q
        )
      );
    };
    reader.readAsDataURL(file);
  };

  const addQuestion = (kind = "auto") => {
    setQuestions((prev) => {
      if (prev.length >= MAX_QUESTIONS) return prev;
      const nextNum = prev.length + 1;
      return [
        ...prev,
        kind === "ai" ? createAiQuestion(nextNum) : createAutoQuestion(nextNum),
      ];
    });
  };

  const removeQuestion = (qIndex) => {
    if (questions.length <= MIN_QUESTIONS) return;
    setQuestions((prev) => prev.filter((_, idx) => idx !== qIndex));
  };

  const updateQuestionText = (qIndex, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, question: value } : q))
    );
  };

  const updateOptionText = (qIndex, optIndex, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== qIndex) return q;
        const nextOptions = [...q.options];
        nextOptions[optIndex] = value;
        return { ...q, options: nextOptions };
      })
    );
  };

  const updateCorrectOption = (qIndex, optIndex) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, correctIndex: optIndex } : q))
    );
  };

  const updateAiSampleAnswer = (qIndex, value) => {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === qIndex ? { ...q, sampleAnswer: value } : q))
    );
  };

  const saveReadingTestToStorage = (testObj) => {
    try {
      const existing = JSON.parse(
        localStorage.getItem("speakbridge_reading_tests") || "[]"
      );
      const updated = [testObj, ...(Array.isArray(existing) ? existing : [])];
      localStorage.setItem("speakbridge_reading_tests", JSON.stringify(updated));
    } catch {
      // ignore storage errors
    }
  };

  const autoIndexed = questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => q.type !== "ai");
  const aiIndexed = questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q }) => q.type === "ai");

  const handleSaveTest = (e) => {
    e.preventDefault();
    setFeedback({ type: "", text: "" });

    if (!title.trim()) {
      setFeedback({ type: "error", text: "Test sarlavhasini kiriting." });
      return;
    }

    if (category === "listening" && !audioData) {
      setFeedback({ type: "error", text: "Listening uchun audio fayl kiriting." });
      return;
    }

    if (category === "reading" && !passage.trim()) {
      setFeedback({
        type: "error",
        text: "Reading bo‘limi uchun o‘qish matnini (passage) kiriting.",
      });
      return;
    }

    if (questions.length < MIN_QUESTIONS) {
      setFeedback({
        type: "error",
        text: `Kamida ${MIN_QUESTIONS} ta savol bo‘lishi kerak (10 ta dastur tekshiradigan test + 5 ta AI tekshiradigan yozma savol).`,
      });
      return;
    }

    if (autoIndexed.length < AUTO_QUESTIONS_COUNT || aiIndexed.length < AI_QUESTIONS_COUNT) {
      setFeedback({
        type: "error",
        text: `Kamida ${AUTO_QUESTIONS_COUNT} ta test savol va ${AI_QUESTIONS_COUNT} ta yozma (AI) savol bo‘lishi shart.`,
      });
      return;
    }

    for (let i = 0; i < autoIndexed.length; i++) {
      const { q } = autoIndexed[i];
      const filledOpts = q.options.map((o) => o.trim()).filter(Boolean);
      if (!q.question.trim()) {
        setFeedback({
          type: "error",
          text: `Dastur tekshiradigan ${i + 1}-test savol matnini kiriting.`,
        });
        return;
      }
      if (filledOpts.length < 2) {
        setFeedback({
          type: "error",
          text: `Dastur tekshiradigan ${i + 1}-test savolga kamida 2 ta variant kiriting.`,
        });
        return;
      }
    }

    for (let i = 0; i < aiIndexed.length; i++) {
      const { q } = aiIndexed[i];
      if (!q.question.trim()) {
        setFeedback({
          type: "error",
          text: `AI tekshiradigan ${i + 1}-yozma savol matnini kiriting.`,
        });
        return;
      }
    }

    const formattedAuto = autoIndexed.map(({ q }, idx) => {
      const options = q.options.map((o) => o.trim()).filter(Boolean);
      const selectedCorrect = q.options[q.correctIndex]?.trim();
      return {
        id: q.id || `auto-${idx + 1}`,
        number: idx + 1,
        gradedBy: "system",
        type: "multiple-choice",
        question: q.question.trim(),
        image: q.imageData || "",
        options,
        correctIndex: q.correctIndex,
        correctAnswer: selectedCorrect || options[0],
      };
    });

    const formattedAi = aiIndexed.map(({ q }, idx) => ({
      id: q.id || `ai-${idx + 1}`,
      number: formattedAuto.length + idx + 1,
      gradedBy: "ai",
      type: "open-text",
      question: q.question.trim(),
      sampleAnswer: (q.sampleAnswer || "").trim(),
      aiEndpoint: `${API_URL}/api/reading/grade`,
    }));

    const combinedQuestions = [...formattedAuto, ...formattedAi];

    if (category === "listening") {
      addListeningTest({
        id: `custom-listening-${Date.now()}`,
        title: title.trim(),
        level,
        maxPlays: 2,
        audioUrl: audioData,
        audioName: audioFileName,
        totalQuestions: combinedQuestions.length,
        systemGradedCount: formattedAuto.length,
        aiGradedCount: formattedAi.length,
        questions: combinedQuestions,
      });

      setTitle("");
      setAudioData("");
      setAudioFileName("");
      setQuestions(createInitialQuestions());
      setFeedback({
        type: "success",
        text: `Listening testi (${combinedQuestions.length} ta savol: ${formattedAuto.length} ta test + ${formattedAi.length} ta AI yozma) saqlandi.`,
      });
      return;
    }

    const newReadingTest = {
      id: `custom-reading-${Date.now()}`,
      title: title.trim(),
      level,
      passage: passage.trim(),
      totalQuestions: combinedQuestions.length,
      systemGradedCount: formattedAuto.length,
      aiGradedCount: formattedAi.length,
      questions: combinedQuestions,
    };

    if (typeof addReadingTest === "function") {
      addReadingTest(newReadingTest);
    }
    saveReadingTestToStorage(newReadingTest);

    setTitle("");
    setPassage("");
    setQuestions(createInitialQuestions());
    setFeedback({
      type: "success",
      text: `Reading testi (${combinedQuestions.length} ta savol: ${formattedAuto.length} ta test + ${formattedAi.length} ta AI yozma) saqlandi.`,
    });
  };

  const handleLogout = () => {
    logout();
    navigate("/auth");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <header className="sticky top-0 z-10 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-blue-600 dark:text-blue-400">
            SpeakBridge AI — Admin Panel
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ro‘yxatdan o‘tgan o‘quvchilar va Listening / Reading test qo‘shish
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 rounded-xl text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 hover:bg-red-100 dark:hover:bg-red-900/30 transition"
          >
            Chiqish
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              setActiveTab("attendance");
              setFeedback({ type: "", text: "" });
            }}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition ${
              activeTab === "attendance"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Ro‘yxatdan o‘tganlar ({students.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("add-test");
              setFeedback({ type: "", text: "" });
            }}
            className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition ${
              activeTab === "add-test"
                ? "bg-blue-600 text-white shadow-sm"
                : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            Test qo‘shish
          </button>
        </div>

        {activeTab === "attendance" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 justify-between">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Ism-familiya, sinf yoki login bo‘yicha qidirish..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                {[
                  { id: "all", label: "Barchasi" },
                  { id: "active", label: "Kirganlar" },
                  { id: "inactive", label: "Kirmaganlar" },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`px-4 py-2.5 rounded-xl text-sm font-medium transition ${
                      statusFilter === tab.id
                        ? "bg-slate-900 dark:bg-blue-600 text-white"
                        : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
              <table className="w-full text-left text-sm min-w-[720px]">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3.5 px-4 font-medium">Ism va familiya</th>
                    <th className="py-3.5 px-4 font-medium">Sinf</th>
                    <th className="py-3.5 px-4 font-medium">Login</th>
                    <th className="py-3.5 px-4 font-medium">Holat</th>
                    <th className="py-3.5 px-4 font-medium">Oxirgi kirish</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {studentsLoading ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Ro‘yxatdan o‘tganlar yuklanmoqda...
                      </td>
                    </tr>
                  ) : studentsError ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-red-600 dark:text-red-400">
                        {studentsError}
                      </td>
                    </tr>
                  ) : filteredStudents.length > 0 ? (
                    filteredStudents.map((student) => (
                      <tr
                        key={student.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
                      >
                        <td className="py-3.5 px-4 font-medium">
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                student.loggedIn ? "bg-emerald-500" : "bg-red-500"
                              }`}
                            />
                            <span>{student.name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                          {student.grade || "—"}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700 dark:text-slate-200">
                          {student.username || "—"}
                        </td>
                        <td className="py-3.5 px-4">
                          {student.loggedIn ? (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300">
                              Faol
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300">
                              Kirmadi
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 text-xs">
                          {student.lastSeen || (student.loggedIn ? "Faol" : "Kirmadi")}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        Hozircha ro‘yxatdan o‘tgan foydalanuvchi topilmadi.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "add-test" && (
          <form
            onSubmit={handleSaveTest}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1.5">Bo‘lim (faqat 2 ta)</label>
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setFeedback({ type: "", text: "" });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                >
                  <option value="listening">Listening</option>
                  <option value="reading">Reading</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">Test nomi</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    category === "reading"
                      ? "Masalan: Reading Passage 1"
                      : "Masalan: Listening Part 1"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-1.5">Daraja</label>
                <input
                  type="text"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                  placeholder="CEFR B1 / IELTS Band 5.5"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
            </div>

            {category === "listening" ? (
              <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 space-y-2">
                <label className="block text-sm font-semibold text-blue-900 dark:text-blue-200">
                  1. Listening audio fayl (MP3 / WAV / OGG)
                </label>
                <input
                  type="file"
                  accept="audio/*"
                  onChange={handleAudioUpload}
                  className="block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-sm file:font-medium file:bg-blue-600 file:text-white hover:file:bg-blue-700 cursor-pointer"
                />
                {audioFileName && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                    Tanlangan audio: {audioFileName}
                  </p>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 space-y-2">
                <label className="block text-sm font-semibold text-blue-900 dark:text-blue-200">
                  1. Reading matni (Passage)
                </label>
                <textarea
                  rows={5}
                  value={passage}
                  onChange={(e) => setPassage(e.target.value)}
                  placeholder="O‘quvchilar o‘qib javob beradigan matnni kiriting..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            )}

            <div className="space-y-4 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold">
                    2. Savollar — jami {questions.length} ta (min {MIN_QUESTIONS} ta:{" "}
                    {autoIndexed.length} ta test + {aiIndexed.length} ta AI yozma)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    10 ta test savolni dasturning o‘zi tekshiradi, 5 ta yozma savolni esa AI tekshiradi.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addQuestion("auto")}
                    disabled={questions.length >= MAX_QUESTIONS}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition"
                  >
                    + Test savol qo‘shish
                  </button>
                  <button
                    type="button"
                    onClick={() => addQuestion("ai")}
                    disabled={questions.length >= MAX_QUESTIONS}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 disabled:opacity-50 transition"
                  >
                    + Yozma (AI) savol qo‘shish
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  Dastur tekshiradigan test savollari ({autoIndexed.length} ta — min 10)
                </h3>

                {autoIndexed.map(({ q, idx }, autoPos) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Test savol #{autoPos + 1} (Dastur tekshiradi)
                      </span>
                      {questions.length > MIN_QUESTIONS && autoIndexed.length > AUTO_QUESTIONS_COUNT && (
                        <button
                          type="button"
                          onClick={() => removeQuestion(idx)}
                          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                        >
                          O‘chirish
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => updateQuestionText(idx, e.target.value)}
                      placeholder={`${autoPos + 1}-test savol matni`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />

                    {category === "listening" && (
                      <div className="space-y-1">
                        <label className="block text-xs text-slate-500 dark:text-slate-400">
                          Rasm (ixtiyoriy)
                        </label>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleQuestionImageUpload(idx, e)}
                          className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-200 dark:file:bg-slate-700 file:text-slate-800 dark:text-slate-200 cursor-pointer"
                        />
                        {q.imageData && (
                          <img
                            src={q.imageData}
                            alt={`Savol ${autoPos + 1}`}
                            className="mt-1.5 max-h-36 rounded-xl border border-slate-200 dark:border-slate-700 object-contain"
                          />
                        )}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {q.options.map((opt, optIdx) => (
                        <div
                          key={optIdx}
                          className="flex items-center gap-2 bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700"
                        >
                          <input
                            type="radio"
                            name={`correct-${q.id}`}
                            checked={q.correctIndex === optIdx}
                            onChange={() => updateCorrectOption(idx, optIdx)}
                            title="To‘g‘ri javob"
                            className="accent-emerald-600"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => updateOptionText(idx, optIdx, e.target.value)}
                            placeholder={`Variant ${optIdx + 1}`}
                            className="w-full bg-transparent text-sm focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-3 pt-2">
                <h3 className="text-sm font-semibold text-purple-700 dark:text-purple-400">
                  AI tekshiradigan yozma savollar ({aiIndexed.length} ta — min 5)
                </h3>

                {aiIndexed.map(({ q, idx }, aiPos) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-2xl border border-purple-200/80 dark:border-purple-900/50 bg-purple-50/30 dark:bg-purple-950/15 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-purple-600 dark:text-purple-400">
                        Yozma savol #{aiPos + 1} (AI tekshiradi)
                      </span>
                      {questions.length > MIN_QUESTIONS && aiIndexed.length > AI_QUESTIONS_COUNT && (
                        <button
                          type="button"
                          onClick={() => removeQuestion(idx)}
                          className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                        >
                          O‘chirish
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={q.question}
                      onChange={(e) => updateQuestionText(idx, e.target.value)}
                      placeholder={`${aiPos + 1}-yozma savol matni`}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />

                    <textarea
                      rows={2}
                      value={q.sampleAnswer}
                      onChange={(e) => updateAiSampleAnswer(idx, e.target.value)}
                      placeholder="Namuna javob (AI tekshirishi uchun, ixtiyoriy)"
                      className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                    />
                  </div>
                ))}
              </div>
            </div>

            {feedback.text && (
              <div
                className={`p-3.5 rounded-xl text-sm font-medium ${
                  feedback.type === "error"
                    ? "bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
                    : "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition"
            >
              Testni saqlash ({questions.length} ta savol)
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
