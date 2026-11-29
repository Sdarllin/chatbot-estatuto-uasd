const chatBox = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const clearBtn = document.getElementById("clearHistoryBtn");
const suggestedList = document.getElementById("suggestedQuestionsList");
const statusBadge = document.getElementById("statusBar");

const STORAGE_KEY = "uasd_estatuto_chatbot_history_v1";
const WELCOME_MESSAGE =
  "Hola. Soy el chatbot de consulta del Estatuto Orgánico de la UASD. Escribe una pregunta o selecciona cualquiera de las preguntas sugeridas.";

let chatHistory = [];
let emulatorReady = false;
let corpusSections = [];
let useEmulatedBackend = false;
let suggestedQuestions = [
  "¿Cuál es la misión y naturaleza de la UASD?",
  "¿Quiénes integran el Consejo Universitario?",
  "¿Cuáles son las funciones de los Vicerrectores?",
  "¿Cómo se elige al Rector de la UASD?",
  "¿Qué es el Claustro Mayor y cuáles son sus atribuciones?",
  "¿Cuáles son los requisitos para ser Rector o Vicerrector?",
  "¿Cómo está organizado el gobierno de las Facultades?",
  "¿Cuáles son los derechos y deberes de los estudiantes?"
];

const EMBEDDED_STATUTE_FALLBACK = [
  {
    title: "Naturaleza y Misión de la UASD",
    content:
      "La Universidad Autónoma de Santo Domingo (UASD) es una institución pública y autónoma de educación superior, con personalidad jurídica y patrimonio propio, dedicada a la docencia, la investigación y la extensión al servicio de la sociedad dominicana."
  },
  {
    title: "Consejo Universitario",
    content:
      "El Consejo Universitario es un órgano colegiado de gobierno y administración superior, integrado por el Rector (quien lo preside), los Vicerrectores, los Decanos de las Facultades, el Secretario General y las representaciones profesoral, estudiantil y de los empleados establecidas en el Estatuto Orgánico."
  },
  {
    title: "Vicerrectorías y Funciones de los Vicerrectores",
    content:
      "Los Vicerrectores (Docente, de Investigación y Postgrado, de Extensión y Administrativa) asisten al Rector en la dirección y coordinación de sus respectivas áreas, ejecutan políticas institucionales y suplen al Rector según el orden estatutario."
  },
  {
    title: "Claustro Mayor",
    content:
      "El Claustro Mayor es el máximo organismo de decisión de la Universidad, conformado por las autoridades universitarias, los profesores y las representaciones estudiantiles y de servidores universitarios conforme al Estatuto."
  }
];

function formatTime(isoOrDate) {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  return date.toLocaleTimeString("es-DO", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function saveHistoryToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory));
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

function appendMessage(sender, text, timestamp = null, persist = false) {
  if (!chatBox) return;
  const wrapper = document.createElement("div");
  wrapper.className = `message ${sender === "user" ? "user-message" : "bot-message"}`;

  const meta = document.createElement("div");
  meta.className = "message-meta";
  meta.textContent = `${sender === "user" ? "Tú" : "Asistente UASD"} • ${formatTime(timestamp)}`;

  const body = document.createElement("div");
  body.className = "message-body";
  body.textContent = text;

  wrapper.appendChild(meta);
  wrapper.appendChild(body);
  chatBox.appendChild(wrapper);
  chatBox.scrollTop = chatBox.scrollHeight;

  if (persist) {
    chatHistory.push({
      role: sender === "user" ? "user" : "assistant",
      content: text,
      timestamp: timestamp || new Date().toISOString()
    });
    saveHistoryToStorage();
  }
}

function restoreOrSeedConversation() {
  const saved = loadHistoryFromStorage();
  if (chatBox) chatBox.innerHTML = "";

  if (saved.length > 0) {
    chatHistory = [...saved];
    saved.forEach((item) => {
      appendMessage(
        item.role === "user" ? "user" : "bot",
        item.content,
        item.timestamp || null,
        false
      );
    });
  } else {
    appendMessage("bot", WELCOME_MESSAGE, new Date().toISOString(), false);
  }
}

function renderSuggestedQuestions(questions) {
  if (!suggestedList) return;
  suggestedList.innerHTML = "";
  questions.forEach((q) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "suggested-btn";
    btn.textContent = q;
    btn.addEventListener("click", () => {
      if (!userInput || !chatForm) return;
      userInput.value = q;
      chatForm.dispatchEvent(new Event("submit"));
    });
    suggestedList.appendChild(btn);
  });
}

function normalizeText(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ");
}

function extractSectionsFromJson(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => ({
      title: item.titulo || item.articulo || item.title || `Sección ${idx + 1}`,
      content: item.contenido || item.texto || item.content || JSON.stringify(item)
    }));
  }
  const list = raw.secciones || raw.articulos || raw.capitulos || raw.data || [];
  if (Array.isArray(list) && list.length > 0) {
    return list.map((item, idx) => ({
      title: item.titulo || item.articulo || item.title || `Sección ${idx + 1}`,
      content: item.contenido || item.texto || item.content || JSON.stringify(item)
    }));
  }
  return Object.entries(raw)
    .filter(([k]) => k !== "preguntas_sugeridas")
    .map(([key, val]) => ({
      title: key.replace(/_/g, " "),
      content: typeof val === "string" ? val : JSON.stringify(val, null, 2)
    }));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 2000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function initBackendEmulator() {
  if (emulatorReady) return;
  try {
    const paths = ["./data/estatuto_uasd.json", "../data/estatuto_uasd.json"];
    for (const p of paths) {
      const resp = await fetchWithTimeout(p, {}, 2000);
      if (resp.ok) {
        const json = await resp.json();
        if (Array.isArray(json.preguntas_sugeridas) && json.preguntas_sugeridas.length > 0) {
          suggestedQuestions = json.preguntas_sugeridas;
        }
        const parsed = extractSectionsFromJson(json);
        if (parsed.length > 0) {
          corpusSections = parsed;
          break;
        }
      }
    }
  } catch (_) {}

  if (corpusSections.length === 0) {
    corpusSections = EMBEDDED_STATUTE_FALLBACK;
  }
  emulatorReady = true;
}

const localBackendEmulator = {
  async health() {
    await initBackendEmulator();
    return { ok: true, mode: "emulated-client", sections: corpusSections.length };
  },
  async preguntas() {
    await initBackendEmulator();
    return { preguntas: suggestedQuestions };
  },
  async chat(message, history = []) {
    await initBackendEmulator();
    const stopWords = new Set([
      "cual", "cuales", "como", "quien", "quienes", "que", "los", "las",
      "del", "para", "con", "una", "uno", "sobre", "uasd", "estatuto", "organico", "son", "esta"
    ]);

    const prevUserMsg = [...history]
      .reverse()
      .find((m) => m.role === "user")?.content || "";

    const combinedQuery =
      normalizeText(message).split(/\s+/).filter((w) => w.length > 2).length <= 2 && prevUserMsg
        ? `${prevUserMsg} ${message}`
        : message;

    const terms = normalizeText(combinedQuery)
      .split(/\s+/)
      .filter((w) => w.length > 2 && !stopWords.has(w));

    const scored = corpusSections
      .map((sec) => {
        const normTitle = normalizeText(sec.title);
        const normBody = normalizeText(sec.content);
        let score = 0;
        for (const t of terms) {
          if (normTitle.includes(t)) score += 3;
          if (normBody.includes(t)) score += 1;
        }
        return { ...sec, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    if (scored.length === 0) {
      return {
        reply:
          "No encontré coincidencias directas para esa consulta en el Estatuto Orgánico. Prueba con palabras clave como Rector, Vicerrectores, Consejo Universitario, Claustro, Facultades o Estudiantes.",
        sectionsMatched: 0
      };
    }

    return {
      reply: scored.map((item) => `• ${item.title}\n${item.content}`).join("\n\n"),
      sectionsMatched: scored.length
    };
  }
};

async function apiRequest(endpoint, options = {}) {
  if (!useEmulatedBackend) {
    try {
      const res = await fetchWithTimeout(endpoint, options, 2500);
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("application/json")) {
        return await res.json();
      }
      useEmulatedBackend = true;
    } catch (_) {
      useEmulatedBackend = true;
    }
  }

  if (endpoint === "/api/health") return localBackendEmulator.health();
  if (endpoint === "/api/preguntas") return localBackendEmulator.preguntas();
  if (endpoint === "/api/chat") {
    const body = options.body ? JSON.parse(options.body) : {};
    return localBackendEmulator.chat(body.message || "", body.history || []);
  }
  throw new Error("Endpoint no soportado");
}

async function initApp() {
  restoreOrSeedConversation();
  renderSuggestedQuestions(suggestedQuestions);
  if (statusBadge) {
    statusBadge.textContent = "En línea • Conectando con el servicio...";
  }

  try {
    const health = await apiRequest("/api/health");
    const qData = await apiRequest("/api/preguntas");
    if (Array.isArray(qData.preguntas) && qData.preguntas.length > 0) {
      suggestedQuestions = qData.preguntas;
      renderSuggestedQuestions(suggestedQuestions);
    }
    if (statusBadge) {
      statusBadge.textContent = useEmulatedBackend
        ? "En línea • Backend emulado en navegador"
        : health.aiEnabled
          ? "En línea • Servidor Node.js + IA"
          : "En línea • Servidor Node.js";
    }
  } catch (_) {
    if (statusBadge) {
      statusBadge.textContent = "En línea • Backend emulado en navegador";
    }
  }
}

if (chatForm) {
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!userInput) return;
    const message = userInput.value.trim();
    if (!message) return;

    const nowIso = new Date().toISOString();
    appendMessage("user", message, nowIso, true);
    userInput.value = "";
    if (sendBtn) sendBtn.disabled = true;

    try {
      const data = await apiRequest("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history: chatHistory.map(({ role, content }) => ({ role, content }))
        })
      });

      const reply = data.reply || data.response || data.message || "Sin respuesta disponible.";
      appendMessage("bot", reply, new Date().toISOString(), true);
    } catch (_) {
      appendMessage(
        "bot",
        "No fue posible procesar tu consulta en este momento.",
        new Date().toISOString(),
        true
      );
    } finally {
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
    if (chatBox) chatBox.innerHTML = "";
    appendMessage("bot", WELCOME_MESSAGE, new Date().toISOString(), false);
  });
}

initApp();
