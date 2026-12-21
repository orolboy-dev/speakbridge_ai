import { API_URL } from "../config";

const API_BASE = `${API_URL}/api`;

function getAuthHeaders() {
  const token = localStorage.getItem("sb_token");
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...getAuthHeaders(),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || "So‘rovda xatolik yuz berdi");
  }
  return data;
}

export const api = {
  register(payload) {
    return request("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  login(payload) {
    return request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getAdminDashboard() {
    return request("/admin/dashboard", {
      method: "GET",
    });
  },

  checkWriting(essay, prompt) {
    return request("/ai/writing", {
      method: "POST",
      body: JSON.stringify({ essay, prompt }),
    });
  },

  checkSpeaking(transcript, prompt) {
    return request("/ai/speaking", {
      method: "POST",
      body: JSON.stringify({ transcript, prompt }),
    });
  },

  getMockSummary(results) {
    return request("/ai/mock-summary", {
      method: "POST",
      body: JSON.stringify({ results }),
    });
  },
};