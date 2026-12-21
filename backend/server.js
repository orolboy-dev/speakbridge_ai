import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import multer from "multer";
import crypto from "crypto";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

app.use(cors());
app.use(express.json({ limit: "25mb" }));

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// Ma'lumotlarni doimiy saqlash uchun JSON fayl
const DATA_DIR = path.resolve("data");
const DB_FILE = path.join(DATA_DIR, "speakbridge-db.json");

function loadDatabase() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = { users: [], attendance: {}, results: {} };
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), "utf8");
      return initial;
    }
    const raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    return {
      users: Array.isArray(raw?.users) ? raw.users : [],
      attendance:
        raw?.attendance && typeof raw.attendance === "object" ? raw.attendance : {},
      results: raw?.results && typeof raw.results === "object" ? raw.results : {},
    };
  } catch {
    return { users: [], attendance: {}, results: {} };
  }
}

function saveDatabase(db) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), "utf8");
  } catch (err) {
    console.error("DB saqlashda xato:", err.message);
  }
}

const db = loadDatabase();

// ---------- Parol va token ----------
const ADMIN_LOGIN = (process.env.ADMIN_LOGIN || "").trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || "").trim();
const TOKEN_SECRET =
  process.env.TOKEN_SECRET ||
  (ADMIN_PASSWORD || GEMINI_API_KEY
    ? `${ADMIN_PASSWORD}:${GEMINI_API_KEY}`
    : crypto.randomBytes(32).toString("hex"));
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function safeEqual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return `scrypt$${salt}$${crypto.scryptSync(password, salt, 32).toString("hex")}`;
}

function checkPassword(password, stored) {
  const [, salt] = String(stored).split("$");
  return Boolean(salt) && safeEqual(hashPassword(password, salt), stored);
}

// Eski ochiq parollarni bir marta shifrlab qo'yamiz
let migrated = false;
for (const u of db.users) {
  if (u.password && !u.password.startsWith("scrypt$")) {
    u.password = hashPassword(u.password);
    migrated = true;
  }
}
if (migrated) saveDatabase(db);

const sign = (body) =>
  crypto.createHmac("sha256", TOKEN_SECRET).update(body).digest("base64url");

function createToken(id, role) {
  const body = Buffer.from(
    JSON.stringify({ id, role, exp: Date.now() + TOKEN_TTL_MS })
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

function requireAuth(req, res, next) {
  const token = String(req.headers.authorization || "").replace(/^Bearer /, "");
  const [body, signature] = token.split(".");
  if (body && signature && safeEqual(sign(body), signature)) {
    const session = JSON.parse(Buffer.from(body, "base64url").toString());
    if (session.exp > Date.now()) {
      req.session = session;
      return next();
    }
  }
  return res.status(401).json({ ok: false, message: "Qaytadan tizimga kiring." });
}

const publicUser = ({ password, ...user }) => user;

const FALLBACK_WRITING_TOPICS = [
  "Some people believe schools should teach practical life skills such as budgeting and time management alongside traditional subjects. Do you agree or disagree? Give reasons and examples.",
  "Many young people spend several hours a day on social media and video platforms. What are the main effects of this habit on students, and how can they maintain a healthy balance?",
  "In many cities, public transport is becoming faster and cleaner, yet more people still prefer private cars. Why do people choose private cars, and what can encourage more public transport use?",
];

const FALLBACK_SPEAKING_TOPICS = [
  "Describe your favorite book, movie, or school subject. Why do you enjoy it, and how has it influenced you?",
  "Talk about a challenge you faced in your studies or daily life. How did you solve it, and what did you learn?",
  "Do you prefer studying alone or in a group? Explain your reasons with examples.",
  "How has technology changed the way students learn and communicate today?",
  "If you could improve one thing in your school or local community, what would it be and why?",
];

function findUserByUsername(username) {
  const clean = String(username || "").trim().toLowerCase();
  return db.users.find((u) => String(u.username || "").toLowerCase() === clean);
}

function parseJsonObject(rawText) {
  if (!rawText || typeof rawText !== "string") return null;
  const cleaned = rawText
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGeminiInteraction(promptText, inlineAudio = null) {
  if (!GEMINI_API_KEY) {
    throw new Error("GEMINI_API_KEY sozlanmagan.");
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const parts = [{ text: promptText }];
  for (const audio of [inlineAudio].flat().filter(Boolean)) {
    if (audio.label) parts.push({ text: audio.label });
    parts.push({ inlineData: { mimeType: audio.mimeType, data: audio.base64 } });
  }

  const response = await fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts,
        },
      ],
      generationConfig: {
        temperature: 0.35,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error?.message || `Gemini API xatosi (${response.status})`
    );
  }

  const text =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p?.text || "")
      .join("")
      .trim() || "";

  return { text, raw: data };
}

app.get(["/", "/api/health"], (req, res) => {
  res.json({ ok: true, service: "SpeakBridge AI Backend" });
});

app.post("/api/auth/register", (req, res) => {
  const { name = "", grade = "", username = "", password = "" } = req.body || {};

  if (!name.trim() || !username.trim() || !password.trim()) {
    return res.status(400).json({
      ok: false,
      message: "Ism-familiya, login va parolni to‘liq kiriting.",
    });
  }

  if (
    findUserByUsername(username) ||
    [ADMIN_LOGIN.toLowerCase(), "admin"].includes(username.trim().toLowerCase())
  ) {
    return res.status(409).json({
      ok: false,
      message: "Bu login allaqachon ro‘yxatdan o‘tgan.",
    });
  }

  const nowIso = new Date().toISOString();

  const newUser = {
    id: `user-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim(),
    grade: grade.trim() || "7-sinf",
    username: username.trim(),
    password: hashPassword(password),
    role: "student",
    loggedIn: true,
    lastSeen: nowIso,
    createdAt: nowIso,
  };

  db.users.push(newUser);
  db.attendance[newUser.id] = {
    userId: newUser.id,
    loggedIn: true,
    lastSeen: nowIso,
  };
  saveDatabase(db);

  return res.json({
    ok: true,
    token: createToken(newUser.id, "student"),
    role: newUser.role,
    user: publicUser(newUser),
  });
});

app.post("/api/auth/login", (req, res) => {
  const { username = "", password = "" } = req.body || {};

  if (!username.trim() || !password.trim()) {
    return res.status(400).json({
      ok: false,
      message: "Login va parolni kiriting.",
    });
  }

  if (
    ADMIN_LOGIN &&
    ADMIN_PASSWORD &&
    safeEqual(username.trim(), ADMIN_LOGIN) &&
    safeEqual(password, ADMIN_PASSWORD)
  ) {
    return res.json({
      ok: true,
      token: createToken("admin", "admin"),
      role: "admin",
      user: { id: "admin", name: "Administrator", username: ADMIN_LOGIN, role: "admin" },
    });
  }

  const existing = findUserByUsername(username);
  if (!existing || !checkPassword(password, existing.password)) {
    return res.status(401).json({
      ok: false,
      message: "Login yoki parol noto‘g‘ri.",
    });
  }

  const nowIso = new Date().toISOString();
  existing.loggedIn = true;
  existing.lastSeen = nowIso;

  db.attendance[existing.id] = {
    userId: existing.id,
    loggedIn: true,
    lastSeen: nowIso,
  };
  saveDatabase(db);

  return res.json({
    ok: true,
    token: createToken(existing.id, "student"),
    role: "student",
    user: publicUser(existing),
  });
});

app.get(["/api/users", "/api/students", "/api/auth/users"], requireAuth, (req, res) => {
  if (req.session.role !== "admin") {
    return res.status(403).json({ ok: false, message: "Faqat administrator uchun." });
  }
  const users = db.users.map((u) => {
    const att = db.attendance[u.id];
    return {
      ...publicUser(u),
      loggedIn: att ? Boolean(att.loggedIn) : Boolean(u.loggedIn),
      lastSeen: att?.lastSeen || u.lastSeen || "",
      results: Array.isArray(db.results[u.id]) ? db.results[u.id] : [],
    };
  });

  return res.json({ ok: true, users });
});

app.get("/api/results/:userId", requireAuth, (req, res) => {
  const { userId } = req.params;
  if (req.session.role !== "admin" && req.session.id !== userId) {
    return res.status(403).json({ ok: false, message: "Ruxsat yo‘q." });
  }
  const list = Array.isArray(db.results[userId]) ? db.results[userId] : [];
  return res.json({ ok: true, results: list });
});

app.post("/api/results", requireAuth, (req, res) => {
  const { result } = req.body || {};
  const entry = result && typeof result === "object" ? result : req.body;

  if (!entry || typeof entry.score === "undefined") {
    return res
      .status(400)
      .json({ ok: false, message: "Natija ma’lumoti noto‘g‘ri." });
  }

  const key = req.session.id;
  const current = Array.isArray(db.results[key]) ? db.results[key] : [];
  const normalized = {
    id: entry.id || `res-${Date.now()}`,
    section: entry.section || entry.skill || "Mashq",
    skill: entry.skill || String(entry.section || "listening").toLowerCase(),
    score: Math.max(0, Math.min(100, Math.round(Number(entry.score) || 0))),
    date: entry.date || new Date().toISOString().slice(0, 10),
    level: entry.level || "",
    meta: entry.meta || "",
  };

  const updated = [normalized, ...current];
  db.results[key] = updated;
  saveDatabase(db);

  return res.json({ ok: true, result: normalized, results: updated });
});

app.post("/api/ai/writing-topic", async (req, res) => {
  const { level = "CEFR B1 / IELTS Band 5.5", previousTopics = [] } =
    req.body || {};

  try {
    const avoidList =
      Array.isArray(previousTopics) && previousTopics.length > 0
        ? `Avoid repeating these topics:\n- ${previousTopics
            .slice(-5)
            .join("\n- ")}\n\n`
        : "";

    const instruction =
      `You are an English writing examiner.\n` +
      `Generate ONE clear, engaging English essay prompt suitable for ${level}.\n` +
      avoidList +
      `Requirements:\n` +
      `- Write 2-3 clear sentences in English.\n` +
      `- Do NOT add titles, bullet points, or explanations.\n` +
      `- Output ONLY the prompt text.`;

    const result = await callGeminiInteraction(instruction);
    const cleanTopic = (result.text || "").replace(/^["']|["']$/g, "").trim();

    return res.json({
      ok: true,
      topic: cleanTopic || FALLBACK_WRITING_TOPICS[0],
      fallback: !cleanTopic,
    });
  } catch (err) {
    console.error("Writing topic error (fallback used):", err.message);
    const randomTopic =
      FALLBACK_WRITING_TOPICS[
        Math.floor(Math.random() * FALLBACK_WRITING_TOPICS.length)
      ];
    return res.json({
      ok: true,
      topic: randomTopic,
      fallback: true,
    });
  }
});

app.post("/api/ai/writing", async (req, res) => {
  const { essay = "", prompt = "" } = req.body || {};

  if (typeof essay !== "string" || !essay.trim()) {
    return res.status(400).json({ ok: false, message: "Insho matni bo‘sh" });
  }

  const trimmedEssay = essay.trim();
  const wordCount = trimmedEssay.split(/\s+/).filter(Boolean).length;

  try {
    const instruction =
      `You are a strict, honest IELTS/CEFR writing examiner. Do NOT flatter, do NOT inflate scores, and do NOT default to 70%.\n` +
      `Evaluate the student's writing strictly against the given prompt, meaning/relevance, coherence, grammar, and vocabulary.\n\n` +
      `CRITICAL SCORING RULES (0 to 100 integer):\n` +
      `- If the response is off-topic, contradicts the prompt's core question without justification, is gibberish/random text, or fails to answer the prompt meaningfully: score MUST be very low (0% to 25%).\n` +
      `- If the response is very short (e.g. under 40 words) or mostly broken/unclear sentences: score should typically be 10% to 35%.\n` +
      `- Only give 65%+ when the prompt is directly addressed, ideas are clear, and language is genuinely functional.\n` +
      `- Choose exact, varied integer percentages (such as 10, 15, 20, 28, 42, 58, 74, 86) based on actual quality — NEVER use a fixed default score.\n\n` +
      `Task prompt: "${prompt || "Write an essay on the given topic."}"\n` +
      `Word count: ${wordCount}\n` +
      `Student text:\n"""\n${trimmedEssay}\n"""\n\n` +
      `Return ONLY valid JSON with this exact structure:\n` +
      `{"scorePercent": 20, "bandOrLevel": "Below B1 / Band 3.0", "feedback": "qattiq, aniq va samimiy xulosa o'zbek tilida (mavzuga mosligi, ma'nosi va xatolar haqida)", "errors": ["aniq xato va uni qanday to'g'rilash kerakligi o'zbek tilida"]}`;

    const result = await callGeminiInteraction(instruction);
    const parsed = parseJsonObject(result.text);

    if (parsed) {
      const rawScore = Number(parsed.scorePercent ?? parsed.score ?? 15);
      const boundedScore = Number.isFinite(rawScore)
        ? Math.max(0, Math.min(100, Math.round(rawScore)))
        : 15;

      return res.json({
        ok: true,
        scorePercent: boundedScore,
        bandOrLevel: parsed.bandOrLevel || "B1 / Band 5.0",
        feedback: parsed.feedback || "Insho tahlil qilindi.",
        errors: Array.isArray(parsed.errors) ? parsed.errors : [],
      });
    }

    return res.json({
      ok: true,
      scorePercent: 15,
      bandOrLevel: "B1 / Band 4.0",
      feedback: result.text || "Insho tahlil qilindi.",
      errors: [],
    });
  } catch (err) {
    console.error("Writing AI error:", err.message);
    return res.status(502).json({ ok: false, message: err.message });
  }
});

app.post("/api/reading/grade", async (req, res) => {
  const {
    question = "",
    sampleAnswer = "",
    studentAnswer = "",
    passage = "",
  } = req.body || {};

  if (!String(studentAnswer || "").trim()) {
    return res.status(400).json({ ok: false, message: "Javob matni bo‘sh" });
  }

  try {
    const instruction =
      `You are a strict English reading comprehension examiner.\n` +
      `Evaluate the student's short written answer based on the reading passage, question, and optional sample answer.\n` +
      `Give a fair integer score from 0 to 100 (low score if off-topic or inaccurate).\n\n` +
      `Passage: """${String(passage || "").slice(0, 3000)}"""\n` +
      `Question: "${question}"\n` +
      `Sample answer: "${sampleAnswer}"\n` +
      `Student answer: "${studentAnswer}"\n\n` +
      `Return ONLY valid JSON: {"scorePercent": 0, "feedback": "o'zbek tilida qisqa xulosa"}`;

    const result = await callGeminiInteraction(instruction);
    const parsed = parseJsonObject(result.text);
    const rawScore = Number(parsed?.scorePercent ?? 15);

    return res.json({
      ok: true,
      scorePercent: Number.isFinite(rawScore)
        ? Math.max(0, Math.min(100, Math.round(rawScore)))
        : 15,
      feedback: parsed?.feedback || "Javob tekshirildi.",
    });
  } catch (err) {
    console.error("Reading AI grade error:", err.message);
    return res.status(502).json({ ok: false, message: err.message });
  }
});

app.post("/api/speaking/prompt", async (req, res) => {
  const {
    questionNumber = 1,
    totalQuestions = 5,
    level = "CEFR B1 / IELTS Band 5.5",
  } = req.body || {};

  const fallback =
    FALLBACK_SPEAKING_TOPICS[
      (Number(questionNumber) - 1 + FALLBACK_SPEAKING_TOPICS.length) %
        FALLBACK_SPEAKING_TOPICS.length
    ];

  try {
    const instruction =
      `You are an English speaking examiner.\n` +
      `Generate ONE clear speaking question (${questionNumber} of ${totalQuestions}) for level ${level}.\n` +
      `Keep it to 1-2 clear English sentences without titles or extra notes.`;

    const result = await callGeminiInteraction(instruction);
    const clean = (result.text || "").replace(/^["']|["']$/g, "").trim();

    return res.json({
      ok: true,
      prompt: clean || fallback,
    });
  } catch {
    return res.json({
      ok: true,
      prompt: fallback,
    });
  }
});

app.post(
  "/api/ai/speaking",
  upload.fields([
    { name: "audio", maxCount: 1 },
    { name: "audios", maxCount: 30 },
  ]),
  async (req, res) => {
    const { transcript = "", prompt = "" } = req.body || {};
    const files = req.files?.audios || req.files?.audio || [];
    let prompts = [];
    try {
      prompts = [JSON.parse(req.body?.prompts || "[]")].flat();
    } catch {
      // eski frontend: faqat bitta prompt yuboradi
    }

    if (!files.length && !String(transcript || "").trim()) {
      return res
        .status(400)
        .json({ ok: false, message: "Audio fayl yoki nutq matni yuborilmadi." });
    }

    try {
      const instruction =
        `You are a strict English speaking test grader.\n` +
        `Listen carefully to the student's audio answers (and/or read the transcript). Each recording is preceded by its question. Evaluate ALL answers together and give one overall result.\n\n` +
        `STRICT ZERO-SCORE RULES:\n` +
        `- If the student speaks in Uzbek or ANY non-English language instead of English, OR there is no English speech (e.g., only greeting in Uzbek like "Assalomu alaykum", silence, noise, or off-topic non-English speech), you MUST return "scorePercent": 0 and "bandOrLevel": "0% (Ingliz tili yo‘q)".\n` +
        `- Only give scorePercent > 0 when the student actually speaks in English.\n` +
        `- When English IS spoken, use varied integer scores from 1 to 100 based on actual relevance, grammar, vocabulary, and fluency.\n\n` +
        `Prompt: "${prompt || "Speak about the given topic."}"\n` +
        (String(transcript || "").trim()
          ? `Transcript: "${String(transcript).trim()}"\n\n`
          : "\n") +
        `Return ONLY valid JSON: {"scorePercent": 0, "bandOrLevel": "0% (Ingliz tili yo‘q)", "feedback": "o'zbek tilida aniq xulosa", "errors": ["xato va tuzatish"]}`;

      const inlineAudio = files.map((file, i) => ({
        label: `Answer ${i + 1}. Question: "${prompts[i] || prompt}"`,
        base64: file.buffer.toString("base64"),
        mimeType: (file.mimetype || "audio/webm").split(";")[0],
      }));

      const result = await callGeminiInteraction(instruction, inlineAudio);
      const parsed = parseJsonObject(result.text);
      const rawScore = Number(parsed?.scorePercent ?? parsed?.score ?? 0);
      const scorePercent = Number.isFinite(rawScore)
        ? Math.max(0, Math.min(100, Math.round(rawScore)))
        : 0;

      return res.json({
        ok: true,
        scorePercent,
        bandOrLevel:
          scorePercent === 0
            ? parsed?.bandOrLevel || "0% (Ingliz tili yo‘q)"
            : parsed?.bandOrLevel || "B1 / Band 5.0",
        feedback:
          typeof parsed?.feedback === "string" && parsed.feedback.trim()
            ? parsed.feedback.trim()
            : scorePercent === 0
            ? "Javob ingliz tilida berilmagani sababli 0% baholandi."
            : "Nutq tahlil qilindi.",
        errors: Array.isArray(parsed?.errors) ? parsed.errors : [],
      });
    } catch (err) {
      console.error("Speaking AI error:", err.message);
      return res.status(502).json({ ok: false, message: err.message });
    }
  }
);

app.listen(PORT, () => {
  console.log(`SpeakBridge AI Backend running on port ${PORT}`);
});