const chatBox = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const clearBtn = document.getElementById("clearHistoryBtn");
const indexList = document.getElementById("suggestedQuestionsList");
const indexToggle = document.getElementById("indexToggle");
const statusBadge = document.getElementById("statusBar");
const emptyState = document.getElementById("emptyState");
const starterList = document.getElementById("starterList");

const STORAGE_KEY = "uasd_estatuto_chatbot_history_v2";
const MAX_STORED_MESSAGES = 100;
const MAX_HISTORY_SENT = 10;
const STARTERS = [
  "¿Cómo se elige al Rector de la UASD?",
  "¿Cuáles son los derechos y deberes de los estudiantes?",
  "¿Cómo se asciende a Profesor Adjunto o Titular?",
  "¿Qué es el fuero universitario?"
];

let chatHistory = []; // { role, content, timestamp, meta? }
let isSending = false;
let offlineMode = false; // true solo si el servidor no existe (hosting estático); un fallo puntual no lo activa
let offlineCorpus = null;
let questionGroups = [
  {
    nombre: "Preguntas frecuentes",
    preguntas: [
      "¿Cuál es la misión de la UASD?",
      "¿Quiénes integran el Consejo Universitario y cada cuánto se reúne?",
      "¿Cuáles son las funciones de los Vicerrectores?",
      "¿Cómo se elige al Rector de la UASD?"
    ]
  }
];

/* Escudo oficial: si el usuario coloca public/escudo.svg (o .png), se muestra en el membrete. */
function loadCrest() {
  const slot = document.getElementById("crestSlot");
  if (!slot) return;
  const tryLoad = (files) => {
    if (files.length === 0) return;
    const img = new Image();
    img.alt = "Escudo de la Universidad Autónoma de Santo Domingo";
    img.onload = () => {
      slot.appendChild(img);
      syncMastheadHeight();
    };
    img.onerror = () => tryLoad(files.slice(1));
    img.src = files[0];
  };
  tryLoad(["escudo.svg", "escudo.png"]);
}

/* ---------- Utilidades ---------- */

// La altura del membrete cambia con el ancho y al cargar las fuentes; el índice y el scroll dependen de ella.
function syncMastheadHeight() {
  const header = document.getElementById("masthead");
  if (header) document.documentElement.style.setProperty("--masthead-h", header.offsetHeight + "px");
}
window.addEventListener("resize", syncMastheadHeight);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncMastheadHeight);
syncMastheadHeight();

function saveHistoryToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory.slice(-MAX_STORED_MESSAGES)));
  } catch (_) {}
}

function loadHistoryFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function scrollToEnd() {
  window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "smooth" });
}

function updateEmptyState() {
  if (emptyState) emptyState.hidden = chatHistory.length > 0;
}

/* "Artículos 35 y 39: Requisitos para ser Rector" -> { ref: "Arts. 35 y 39", name: "Requisitos para ser Rector" } */
function splitTitle(titulo) {
  const i = titulo.indexOf(": ");
  const rawRef = i > 0 ? titulo.slice(0, i) : "";
  const name = i > 0 ? titulo.slice(i + 2) : titulo;
  const ref = rawRef.replace(/^Artículos\b/, "Arts.").replace(/^Artículo\b/, "Art.");
  return { ref, name };
}

/* Texto con **negritas** a nodos DOM (sin innerHTML). */
function appendInline(parent, text) {
  text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
    if (!part) return;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      parent.appendChild(el("strong", "", part.slice(2, -2)));
    } else {
      parent.appendChild(document.createTextNode(part));
    }
  });
}

/* Párrafos y viñetas de la respuesta de la IA. */
function renderRichText(container, text) {
  text
    .replace(/\r/g, "")
    .split(/\n{2,}/)
    .forEach((chunk) => {
      const lines = chunk.split("\n").filter((l) => l.trim());
      if (lines.length === 0) return;
      const isList = lines.every((l) => /^\s*([*\-•])\s+/.test(l));
      if (isList) {
        const ul = el("ul");
        lines.forEach((l) => {
          const li = el("li");
          appendInline(li, l.replace(/^\s*([*\-•])\s+/, ""));
          ul.appendChild(li);
        });
        container.appendChild(ul);
      } else {
        const p = el("p");
        lines.forEach((l, idx) => {
          if (idx > 0) p.appendChild(document.createElement("br"));
          appendInline(p, l.trim());
        });
        container.appendChild(p);
      }
    });
}

/* Contenido de un artículo en párrafos: uno por cada cita "(Art. N)." */
function renderSectionBlock(container, section) {
  const { ref, name } = splitTitle(section.titulo);
  const block = el("div", "answer-block");
  const h3 = el("h3", "", name);
  if (ref) h3.appendChild(el("span", "ref", ref));
  block.appendChild(h3);
  section.contenido
    .replace(/(\(Arts?\.[^)]*\)\.)\s+/g, "$1\n\n")
    .split("\n\n")
    .forEach((para) => {
      if (para.trim()) block.appendChild(el("p", "", para.trim()));
    });
  container.appendChild(block);
}

function copyText(text, button) {
  const done = () => {
    button.textContent = "Copiado";
    setTimeout(() => (button.textContent = "Copiar respuesta"), 1800);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => {});
  }
}

/* ---------- Render de mensajes ---------- */

function renderUserTurn(text) {
  chatBox.appendChild(el("h2", "turn-user", text));
}

function renderBotTurn(entry) {
  const turn = el("article", "turn-bot");
  const meta = entry.meta || {};

  if (Array.isArray(meta.sections) && meta.sections.length > 0) {
    meta.sections.forEach((s) => renderSectionBlock(turn, s));
  } else if (meta.mode === "none" || meta.mode === "social") {
    const wrap = el("div", meta.mode === "none" ? "turn-notice" : "");
    renderRichText(wrap, entry.content);
    turn.appendChild(wrap);
  } else {
    renderRichText(turn, entry.content);
  }

  const sources = Array.isArray(meta.sources) ? meta.sources : [];
  const canCopy = meta.mode !== "social";
  if (sources.length > 0 || canCopy) {
    const footer = el("div", "turn-footer");
    if (sources.length > 0) {
      footer.appendChild(el("span", "", "Fuente en el Estatuto:"));
      sources.forEach((titulo) => {
        const { ref } = splitTitle(titulo);
        const cite = el("span", "cite", ref || titulo);
        cite.title = titulo;
        footer.appendChild(cite);
      });
    }
    if (canCopy) {
      const copy = el("button", "copy-btn", "Copiar respuesta");
      copy.type = "button";
      copy.addEventListener("click", () => copyText(entry.content, copy));
      footer.appendChild(copy);
    }
    turn.appendChild(footer);
  }
  chatBox.appendChild(turn);
}

function renderEntry(entry) {
  if (entry.role === "user") renderUserTurn(entry.content);
  else renderBotTurn(entry);
}

function pushEntry(entry) {
  chatHistory.push(entry);
  saveHistoryToStorage();
  renderEntry(entry);
  updateEmptyState();
  scrollToEnd();
}

function showThinking() {
  const node = el("div", "thinking", "Buscando en el Estatuto");
  node.setAttribute("role", "status");
  chatBox.appendChild(node);
  scrollToEnd();
  return node;
}

function restoreConversation() {
  chatHistory = loadHistoryFromStorage();
  chatBox.innerHTML = "";
  chatHistory.forEach(renderEntry);
  updateEmptyState();
}

/* ---------- Índice de preguntas ---------- */

function askFromUI(question) {
  if (isSending || !userInput || !chatForm) return;
  userInput.value = question;
  closeIndex();
  chatForm.requestSubmit();
}

function renderIndex() {
  if (!indexList) return;
  indexList.innerHTML = "";
  questionGroups.forEach((group, gi) => {
    const details = el("details", "index-group");
    if (gi === 0) details.open = true;
    details.appendChild(el("summary", "", group.nombre));
    const ul = el("ul");
    group.preguntas.forEach((q) => {
      const li = el("li");
      const btn = el("button", "question-btn", q);
      btn.type = "button";
      btn.addEventListener("click", () => askFromUI(q));
      li.appendChild(btn);
      ul.appendChild(li);
    });
    details.appendChild(ul);
    indexList.appendChild(details);
  });

  if (starterList) {
    starterList.innerHTML = "";
    const all = questionGroups.flatMap((g) => g.preguntas);
    const picks = STARTERS.filter((q) => all.includes(q));
    (picks.length ? picks : all.slice(0, 4)).forEach((q) => {
      const li = el("li");
      const btn = el("button", "", q);
      btn.type = "button";
      btn.addEventListener("click", () => askFromUI(q));
      li.appendChild(btn);
      starterList.appendChild(li);
    });
  }
}

function setIndexOpen(open) {
  document.body.classList.toggle("index-open", open);
  if (indexToggle) indexToggle.setAttribute("aria-expanded", String(open));
}
function closeIndex() {
  setIndexOpen(false);
}

/* ---------- Comunicación con el servidor ---------- */

async function fetchWithTimeout(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// Devuelve el JSON si el servidor responde bien; null si el endpoint no existe (hosting estático);
// lanza error ante fallos de red/timeout/5xx para que NO se active el modo sin servidor por un fallo puntual.
async function serverRequest(endpoint, options = {}, timeoutMs = 10000) {
  const res = await fetchWithTimeout(endpoint, options, timeoutMs);
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) return null;
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || `Error ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}

async function loadOfflineCorpus() {
  if (offlineCorpus) return offlineCorpus;
  const resp = await fetchWithTimeout("./data/estatuto_uasd.json", {}, 8000);
  if (!resp.ok) throw new Error("No se pudo cargar el Estatuto");
  offlineCorpus = await resp.json();
  return offlineCorpus;
}

async function offlineChat(message, history) {
  const corpus = await loadOfflineCorpus();
  const social = Retrieval.detectConversationalIntent(message);
  if (social) return { reply: social, sectionsMatched: 0, mode: "social" };
  const matches = Retrieval.recuperarContextoEstatuto(message, history, corpus.secciones || []);
  if (matches.length === 0) {
    return { reply: Retrieval.NO_MATCH_MESSAGE, sectionsMatched: 0, mode: "none" };
  }
  return {
    reply: Retrieval.generarRespuestaLocal(matches),
    sectionsMatched: matches.length,
    mode: "local",
    sources: matches.map((s) => s.titulo),
    sections: matches.map((s) => ({ titulo: s.titulo, contenido: s.contenido }))
  };
}

async function askQuestion(message, historyBeforeMessage) {
  if (!offlineMode) {
    try {
      const data = await serverRequest(
        "/api/chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, history: historyBeforeMessage })
        },
        35000 // la IA puede tardar; no cortar a los pocos segundos
      );
      if (data) return data;
      offlineMode = true; // el servidor no tiene API: hosting estático
    } catch (err) {
      // Errores del cliente (mensaje inválido, límite de consultas): se muestran tal cual.
      if (err.status && err.status < 500) throw err;
      // Fallo puntual del servidor: se responde en local sin desactivar el servidor para la próxima consulta.
      try {
        return await offlineChat(message, historyBeforeMessage);
      } catch (_) {
        throw err;
      }
    }
  }
  return offlineChat(message, historyBeforeMessage);
}

/* ---------- Inicio ---------- */

function setStatus(text) {
  if (statusBadge) statusBadge.textContent = text;
}

async function initApp() {
  restoreConversation();
  renderIndex();
  setStatus("Conectando con el servicio...");

  try {
    const health = await serverRequest("/api/health", {}, 15000); // 15 s: tolera arranques en frío
    if (!health) throw new Error("sin servidor");
    const qData = await serverRequest("/api/preguntas", {}, 15000);
    if (qData && Array.isArray(qData.grupos) && qData.grupos.length > 0) {
      questionGroups = qData.grupos;
      renderIndex();
    }
    setStatus(health.aiEnabled ? "Respuestas redactadas con IA" : "Respuestas con búsqueda local, sin IA");
  } catch (_) {
    try {
      const corpus = await loadOfflineCorpus();
      offlineMode = true;
      if (Array.isArray(corpus.grupos) && corpus.grupos.length > 0) {
        questionGroups = corpus.grupos;
        renderIndex();
      }
      setStatus("Sin servidor: búsqueda local en el navegador");
    } catch (_) {
      setStatus("Sin conexión con el servicio. Recarga la página en unos segundos.");
    }
  }
}

/* ---------- Envío de mensajes ---------- */

function autosize() {
  if (!userInput) return;
  userInput.style.height = "auto";
  userInput.style.height = Math.min(userInput.scrollHeight, 144) + "px";
}

if (userInput) {
  userInput.addEventListener("input", autosize);
  userInput.addEventListener("keydown", (e) => {
    // Enter envía; Shift+Enter agrega un salto de línea.
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      chatForm.requestSubmit();
    }
  });
}

if (chatForm) {
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!userInput || isSending) return;
    const message = userInput.value.trim();
    if (!message) return;

    isSending = true;
    if (sendBtn) sendBtn.disabled = true;

    // Historial previo SIN el mensaje actual (el servidor lo recibe aparte en "message").
    const historyBefore = chatHistory
      .slice(-MAX_HISTORY_SENT)
      .map(({ role, content }) => ({ role, content }));

    pushEntry({ role: "user", content: message, timestamp: new Date().toISOString() });
    userInput.value = "";
    autosize();
    const thinking = showThinking();

    try {
      const data = await askQuestion(message, historyBefore);
      const reply = data.reply || data.response || data.message || "Sin respuesta disponible.";
      thinking.remove();
      pushEntry({
        role: "assistant",
        content: reply,
        timestamp: new Date().toISOString(),
        meta: { mode: data.mode, sources: data.sources, sections: data.sections }
      });
    } catch (err) {
      thinking.remove();
      const text =
        err && err.status && err.status < 500 && err.message
          ? err.message
          : "No se pudo procesar la consulta. Inténtalo de nuevo en unos segundos.";
      pushEntry({
        role: "assistant",
        content: text,
        timestamp: new Date().toISOString(),
        meta: { mode: "none" }
      });
    } finally {
      isSending = false;
      if (sendBtn) sendBtn.disabled = false;
      userInput.focus();
    }
  });
}

if (clearBtn) {
  clearBtn.addEventListener("click", () => {
    chatHistory = [];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    chatBox.innerHTML = "";
    updateEmptyState();
    closeIndex();
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (userInput) userInput.focus();
  });
}

if (indexToggle) {
  indexToggle.addEventListener("click", () => setIndexOpen(!document.body.classList.contains("index-open")));
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeIndex();
});

loadCrest();
initApp();
