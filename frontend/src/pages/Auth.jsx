import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext";
import ThemeToggle from "../components/ThemeToggle";

const GRADES = ["5-sinf", "6-sinf", "7-sinf", "8-sinf", "9-sinf", "10-sinf", "11-sinf"];

export default function Auth() {
  const { user, registerUser, loginUser } = useApp();
  const navigate = useNavigate();

  // "login" yoki "register"
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("7-sinf");
  const [gradeOpen, setGradeOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const gradeDropdownRef = useRef(null);
  const isRegister = mode === "register";

  useEffect(() => {
    if (user) {
      navigate(user.role === "admin" ? "/admin" : "/account", { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (gradeDropdownRef.current && !gradeDropdownRef.current.contains(e.target)) {
        setGradeOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setGradeOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (!isRegister) setGradeOpen(false);
  }, [isRegister]);

  const submitWithMode = async (targetMode) => {
    setError("");
    setGradeOpen(false);

    if (!username.trim() || !password.trim()) {
      setError("Login va parolni kiriting.");
      return;
    }

    if (targetMode === "register" && !name.trim()) {
      setError("Ism va familiyani kiriting.");
      return;
    }

    setSubmitting(true);
    try {
      const result =
        targetMode === "register"
          ? await registerUser({ name, grade, username, password })
          : await loginUser({ username, password });

      if (result.ok) {
        navigate(result.role === "admin" ? "/admin" : "/account", { replace: true });
      } else {
        setError(result.message || "Kirish yoki ro‘yxatdan o‘tishda xatolik.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterClick = () => {
    if (!isRegister) {
      setError("");
      setMode("register");
      return;
    }
    submitWithMode("register");
  };

  const handleLoginClick = () => {
    if (isRegister) {
      setError("");
      setMode("login");
      return;
    }
    submitWithMode("login");
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    submitWithMode(mode);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-blue-600 dark:text-blue-400">
              SpeakBridge AI
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {isRegister
                ? "Yangi o‘quvchi sifatida ro‘yxatdan o‘tish"
                : "Oldin ro‘yxatdan o‘tgan bo‘lsangiz login va parol bilan kiring"}
            </p>
          </div>
          <ThemeToggle compact />
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {isRegister && (
            <>
              <div>
                <label className="block text-sm font-medium mb-1">
                  Ism va familiya
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Masalan: Azizbek Karimov"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                />
              </div>

              <div ref={gradeDropdownRef} className="relative">
                <label className="block text-sm font-medium mb-1">
                  Sinf (5–11)
                </label>
                <button
                  type="button"
                  aria-haspopup="listbox"
                  aria-expanded={gradeOpen}
                  onClick={() => setGradeOpen((prev) => !prev)}
                  className={`w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border text-sm flex items-center justify-between transition focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                    gradeOpen
                      ? "border-blue-500 ring-2 ring-blue-500/30"
                      : "border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <span>{grade}</span>
                  <svg
                    className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                      gradeOpen ? "rotate-180 text-blue-500" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {gradeOpen && (
                  <ul
                    role="listbox"
                    className="absolute left-0 right-0 mt-1.5 z-20 rounded-2xl bg-slate-900 border border-slate-700/90 shadow-xl shadow-black/40 p-1.5 space-y-0.5 overflow-hidden"
                  >
                    {GRADES.map((g) => {
                      const active = grade === g;
                      return (
                        <li key={g} role="option" aria-selected={active}>
                          <button
                            type="button"
                            onClick={() => {
                              setGrade(g);
                              setGradeOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-xl text-sm font-medium transition flex items-center justify-between ${
                              active
                                ? "bg-blue-600 text-white"
                                : "text-slate-200 hover:bg-slate-800"
                            }`}
                          >
                            <span>{g}</span>
                            {active && <span className="text-xs opacity-90">✓</span>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Login</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Loginni kiriting"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Parol</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
            />
          </div>

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={handleRegisterClick}
              className={`w-full py-2.5 rounded-xl font-medium text-sm transition disabled:opacity-60 ${
                isRegister
                  ? "bg-blue-600 hover:bg-blue-700 text-white"
                  : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              }`}
            >
              {submitting && isRegister ? "Kuting..." : "Ro‘yxatdan o‘tish"}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={handleLoginClick}
              className={`w-full py-2.5 rounded-xl font-medium text-sm transition disabled:opacity-60 ${
                !isRegister
                  ? "bg-blue-600 hover:bg-blue-700 text-white"
                  : "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
              }`}
            >
              {submitting && !isRegister ? "Kuting..." : "Kirish"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}