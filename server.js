const fs = require("fs");
const path = require("path");

// Carga mínima de .env (sin dependencias). Las variables ya definidas en el entorno tienen prioridad.
function loadEnvFile(file) {
  try {
    const raw = fs.readFileSync(file, "utf-8");
    raw.split(/\r?\n/).forEach((line) => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m || m[0].trim().startsWith("#")) return;
      const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    });
  } catch (_) {
    /* .env es opcional */
  }
}
loadEnvFile(path.join(__dirname, ".env"));

const express = require("express");
const Retrieval = require("./public/retrieval.js");
const { consultarGemini, sanitizeHistory } = require("./lib/gemini.js");

const app = express();
const PORT = process.env.PORT || 10000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const MAX_MESSAGE_LENGTH = 800;

app.set("trust proxy", 1); // detrás de Render/Heroku/etc. para que req.ip sea la IP real
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/data", express.static(path.join(__dirname, "data"))); // permite el modo sin servidor del navegador

const DATA_PATH = path.join(__dirname, "data", "estatuto_uasd.json");
let estatutoData = { preguntas_sugeridas: [], secciones: [] };

try {
  estatutoData = JSON.parse(fs.readFileSync(DATA_PATH, "utf-8"));
} catch (err) {
  console.error("Error cargando data/estatuto_uasd.json:", err.message);
}

// Límite simple por IP (en memoria) para no agotar la cuota de la API de IA.
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX = 20;
const hits = new Map();
function chatLimiter(req, res, next) {
  const now = Date.now();
  const ip = req.ip || "unknown";
  const recent = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    return res.status(429).json({ error: "Demasiadas consultas. Espera un minuto e inténtalo de nuevo." });
  }
  recent.push(now);
  hits.set(ip, recent);
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, list] of hits) {
    const fresh = list.filter((t) => now - t < RATE_WINDOW_MS);
    if (fresh.length) hits.set(ip, fresh);
    else hits.delete(ip);
  }
}, RATE_WINDOW_MS).unref();

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    aiEnabled: Boolean(GEMINI_API_KEY),
    sections: Array.isArray(estatutoData.secciones) ? estatutoData.secciones.length : 0
  });
});

app.get("/api/preguntas", (req, res) => {
  res.json({
    preguntas: estatutoData.preguntas_sugeridas || [],
    grupos: estatutoData.grupos || []
  });
});

app.post("/api/chat", chatLimiter, async (req, res) => {
  const body = req.body || {};
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (!message) {
    return res.status(400).json({ error: "El mensaje no puede estar vacío." });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({ error: `El mensaje no puede superar ${MAX_MESSAGE_LENGTH} caracteres.` });
  }

  const socialReply = Retrieval.detectConversationalIntent(message);
  if (socialReply) {
    return res.json({ reply: socialReply, sectionsMatched: 0, mode: "social" });
  }

  const history = sanitizeHistory(body.history);
  const matches = Retrieval.recuperarContextoEstatuto(message, history, estatutoData.secciones || []);

  if (matches.length === 0) {
    return res.json({ reply: Retrieval.NO_MATCH_MESSAGE, sectionsMatched: 0, mode: "none" });
  }

  if (GEMINI_API_KEY) {
    try {
      const reply = await consultarGemini({
        apiKey: GEMINI_API_KEY,
        model: GEMINI_MODEL,
        question: message,
        history,
        sections: matches
      });
      return res.json({
        reply,
        sectionsMatched: matches.length,
        mode: "gemini",
        sources: matches.map((s) => s.titulo)
      });
    } catch (err) {
      console.error("Fallo al consultar Gemini; se usa el respaldo local:", err.message);
    }
  }

  return res.json({
    reply: Retrieval.generarRespuestaLocal(matches),
    sectionsMatched: matches.length,
    mode: "local",
    sources: matches.map((s) => s.titulo),
    sections: matches.map((s) => ({ titulo: s.titulo, contenido: s.contenido }))
  });
});

// Cualquier otra ruta /api desconocida devuelve JSON, no el index.html.
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Ruta no encontrada." });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

// JSON mal formado o cuerpo demasiado grande -> respuesta JSON clara.
app.use((err, req, res, next) => {
  if (err && (err.type === "entity.parse.failed" || err.type === "entity.too.large")) {
    return res.status(err.status || 400).json({ error: "Solicitud inválida." });
  }
  console.error(err);
  res.status(500).json({ error: "Error interno del servidor." });
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
  console.log(GEMINI_API_KEY ? `IA activada (${GEMINI_MODEL})` : "IA desactivada: usando respaldo local (define GEMINI_API_KEY para activarla)");
});
