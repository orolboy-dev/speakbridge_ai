const STORAGE_KEY = "sb_progress_history";

export function getProgressHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addProgressEntry({ section, score, level = "B1", note = "" }) {
  const current = getProgressHistory();
  const entry = {
    id: Date.now(),
    date: new Date().toLocaleDateString("uz-UZ", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    section,
    score: Math.min(100, Math.max(0, Number(score) || 0)),
    level,
    note,
  };
  const updated = [entry, ...current].slice(0, 50);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  return updated;
}

export function clearProgressHistory() {
  localStorage.removeItem(STORAGE_KEY);
}