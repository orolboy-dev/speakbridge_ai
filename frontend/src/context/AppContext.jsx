import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { API_URL } from "../config";

const AppContext = createContext(null);

function authHeaders() {
  return { Authorization: `Bearer ${localStorage.getItem("sb_token") || ""}` };
}


function getResultsStorageKey(userObj) {
  const id = userObj?.id || userObj?.username || "guest";
  return `sb_results_${id}`;
}

function readStoredResults(userObj) {
  try {
    const userKey = getResultsStorageKey(userObj);
    const rawUser = localStorage.getItem(userKey);
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (Array.isArray(parsed)) return parsed;
    }

  } catch {}
  return [];
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("sb_user");
      // Tokeni yo‘q eski sessiya: qaytadan kirish kerak
      if (!localStorage.getItem("sb_token")) return null;
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [customListeningTests, setCustomListeningTests] = useState(() => {
    try {
      const saved = localStorage.getItem("sb_listening_tests");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [results, setResults] = useState(() => {
    try {
      const savedUser = localStorage.getItem("sb_user");
      const parsedUser = savedUser ? JSON.parse(savedUser) : null;
      return readStoredResults(parsedUser);
    } catch {
      return [];
    }
  });

  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem("sb_theme") === "dark";
    } catch {
      return false;
    }
  });

  const refreshResults = useCallback(async (targetUser) => {
    const activeUser = targetUser || user;
    const localList = readStoredResults(activeUser);
    setResults(localList);

    const userId = activeUser?.id || activeUser?.username;
    if (!userId) return;

    try {
      const res = await fetch(
        `${API_URL}/api/results/${encodeURIComponent(userId)}`,
        { headers: authHeaders() }
      );
      if (!res.ok) return;
      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data?.results) && data.results.length > 0) {
        setResults(data.results);
        try {
          localStorage.setItem(
            getResultsStorageKey(activeUser),
            JSON.stringify(data.results)
          );
        } catch {}
      }
    } catch {
      // backend offline bo'lsa local natijalar saqlanib qoladi
    }
  }, [user]);

  useEffect(() => {
    refreshResults(user);
  }, [user, refreshResults]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("sb_theme", darkMode ? "dark" : "light");
    } catch {}
  }, [darkMode]);

  useEffect(() => {
    try {
      if (user) {
        localStorage.setItem("sb_user", JSON.stringify(user));
      } else {
        localStorage.removeItem("sb_user");
      }
    } catch {}
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(
        "sb_listening_tests",
        JSON.stringify(customListeningTests)
      );
    } catch {}
  }, [customListeningTests]);

  const toggleDarkMode = () => setDarkMode((prev) => !prev);

  const registerUser = async ({ name, grade, username, password }) => {
    const cleanName = (name || "").trim();
    const cleanUser = (username || "").trim();
    const cleanPass = (password || "").trim();
    const studentGrade = grade || "7-sinf";

    if (!cleanName) {
      return { ok: false, message: "Ism va familiyani kiriting." };
    }

    try {
      const res = await fetch(`${API_URL}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          fullName: cleanName,
          grade: studentGrade,
          username: cleanUser,
          password: cleanPass,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        return {
          ok: false,
          message: data.message || "Ro‘yxatdan o‘tishda xatolik yuz berdi.",
        };
      }

      const registeredUser = {
        ...(data.user || {}),
        name: data.user?.name || cleanName,
        username: data.user?.username || cleanUser,
        grade: data.user?.grade || studentGrade,
        role: "student",
      };

      localStorage.setItem("sb_token", data.token);
      setUser(registeredUser);
      return { ok: true, role: "student" };
    } catch (err) {
      return {
        ok: false,
        message: err.message || "Server bilan bog‘lanib bo‘lmadi.",
      };
    }
  };

  const loginUser = async ({ username, password }) => {
    const cleanUser = (username || "").trim();
    const cleanPass = (password || "").trim();

    try {
      const res = await fetch(`${API_URL}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: cleanUser,
          name: cleanUser,
          password: cleanPass,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false || !data.user) {
        return {
          ok: false,
          message:
            data.message ||
            "Bunday foydalanuvchi topilmadi. Avval ro‘yxatdan o‘ting.",
        };
      }

      const loggedUser = {
        ...data.user,
        role: data.role || "student",
      };

      localStorage.setItem("sb_token", data.token);
      setUser(loggedUser);
      return { ok: true, role: loggedUser.role };
    } catch (err) {
      return {
        ok: false,
        message: err.message || "Server bilan bog‘lanib bo‘lmadi.",
      };
    }
  };

  const logout = () => {
    localStorage.removeItem("sb_token");
    setUser(null);
  };

  const addListeningTest = (newTest) => {
    setCustomListeningTests((prev) => [newTest, ...prev]);
  };

  const addResult = useCallback(
    async (entry) => {
      if (!entry || typeof entry.score === "undefined") return;

      const currentUserId = user?.id || user?.username || "guest";
      const normalized = {
        id:
          entry.id ||
          `res-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        section: entry.section || entry.skill || "Mashq",
        skill: String(entry.skill || entry.section || "writing").toLowerCase(),
        score: Math.max(0, Math.min(100, Math.round(Number(entry.score) || 0))),
        date: entry.date || new Date().toISOString().slice(0, 10),
        level: entry.level || "",
        meta: entry.meta || "",
      };

      setResults((prev) => {
        const safePrev = Array.isArray(prev) ? prev : [];
        const updated = [normalized, ...safePrev];
        try {
          localStorage.setItem(
            getResultsStorageKey(user),
            JSON.stringify(updated)
          );
        } catch {}
        return updated;
      });

      try {
        await fetch(`${API_URL}/api/results`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...authHeaders() },
          body: JSON.stringify({
            userId: currentUserId,
            result: normalized,
          }),
        });
      } catch {
        // backend vaqtincha ulanmagan bo'lsa ham mahalliy natija saqlanib qoladi
      }
    },
    [user]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        customListeningTests,
        results,
        setResults,
        darkMode,
        toggleDarkMode,
        registerUser,
        loginUser,
        refreshResults,
        addResult,
        recordResult: addResult,
        addProgressEntry: addResult,
        logout,
        addListeningTest,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}