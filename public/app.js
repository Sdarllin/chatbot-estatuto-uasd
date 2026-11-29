const chatBox = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const clearBtn = document.getElementById("clearHistoryBtn");
const suggestedList = document.getElementById("suggestedQuestionsList");
const statusBadge = document.getElementById("statusBar");

const STORAGE_KEY = "uasd_estatuto_chatbot_history_v1";
const WELCOME_MESSAGE =
  "¡Hola! Soy el asistente virtual del Estatuto Orgánico de la UASD. Puedes saludarme, hacerme preguntas abiertas (por ejemplo: '¿Qué es la UASD?', '¿Cómo se elige el Rector?', '¿Cuáles son los deberes de los estudiantes?') o elegir una de las preguntas sugeridas.";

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
    title: "Definición, Naturaleza y Misión de la UASD",
    keywords: ["que es la uasd", "uasd", "universidad", "definicion", "naturaleza", "mision", "autonoma", "primada", "historia"],
    content:
      "La Universidad Autónoma de Santo Domingo (UASD) es una institución pública y autónoma de educación superior, heredera de la Universidad Santo Tomás de Aquino (fundada el 28 de octubre de 1538, Primada de América), con personalidad jurídica y patrimonio propio. Su misión es contribuir a elevar los niveles culturales y científicos de la sociedad dominicana mediante la docencia, la investigación científica y la extensión universitaria."
  },
  {
    title: "Principios y Fines Institucionales",
    keywords: ["principios", "fines", "objetivos", "valores", "libertad de catedra", "democracia", "autonomia"],
    content:
      "La UASD se rige por la autonomía académica, administrativa y financiera, el cogobierno democrático, la libertad de cátedra e investigación, la gratuidad/accesibilidad de la enseñanza superior pública y el compromiso con el desarrollo nacional y la justicia social."
  },
  {
    title: "Organismos de Gobierno Universitario",
    keywords: ["gobierno", "organismos", "autoridades", "estructura", "direccion", "cogobierno"],
    content:
      "El gobierno de la UASD se ejerce a través de organismos colegiados y unipersonales: el Claustro Mayor, el Claustro Menor, el Consejo Universitario, la Rectoría, las Vicerrectorías, las Asambleas de Facultad, los Consejos Directivos de Facultad, los Decanatos, las Escuelas y los Centros Regionales."
  },
  {
    title: "Claustro Mayor y Claustro Menor",
    keywords: ["claustro", "claustro mayor", "claustro menor", "eleccion", "elecciones", "reforma estatuto"],
    content:
      "El Claustro Mayor es el máximo organismo de autoridad de la Universidad; le corresponde elegir al Rector y a los Vicerrectores, así como aprobar o modificar el Estatuto Orgánico. El Claustro Menor conoce los informes anuales de gestión y asuntos trascendentes de la vida académica y administrativa."
  },
  {
    title: "Consejo Universitario",
    keywords: ["consejo universitario", "consejo", "integrantes", "miembros", "reglamentos"],
    content:
      "El Consejo Universitario es el órgano superior de gobierno y administración ordinaria, integrado por el Rector (quien lo preside), los Vicerrectores, los Decanos de las Facultades, el Secretario General y las representaciones profesoral, estudiantil y de los servidores universitarios."
  },
  {
    title: "Rectoría y Vicerrectorías",
    keywords: ["rector", "rectoria", "vicerrector", "vicerrectores", "requisitos rector", "funciones vicerrector"],
    content:
      "El Rector es la máxima autoridad ejecutiva y representante legal de la Universidad, elegido por el Claustro Mayor por un período de cuatro años. Le asisten los Vicerrectores Docente, de Investigación y Postgrado, de Extensión y Administrativa en la coordinación de sus respectivas áreas."
  },
  {
    title: "Facultades, Escuelas y Decanatos",
    keywords: ["facultad", "facultades", "escuela", "escuelas", "decano", "decanos", "director escuela"],
    content:
      "Las Facultades agrupan áreas afines del conocimiento y están dirigidas por la Asamblea de Facultad, el Consejo Directivo de Facultad y el Decano. Cada Facultad se divide en Escuelas y Cátedras encargadas de administrar las carreras y asignaturas."
  },
  {
    title: "Personal Académico (Profesores)",
    keywords: ["profesor", "profesores", "docente", "docentes", "catedra", "carrera academica", "adscrito", "titular"],
    content:
      "El personal académico está integrado por los profesores en sus distintas categorías (ayudante, adscrito, titular, meritísimo y honorario), ingresando por concurso de oposición y gozando de libertad de cátedra y estabilidad conforme al Estatuto y el Reglamento de Carrera Docente."
  },
  {
    title: "Estudiantes: Derechos y Deberes",
    keywords: ["estudiante", "estudiantes", "alumno", "alumnos", "derechos", "deberes", "cogobierno estudiantil", "federacion"],
    content:
      "Son estudiantes quienes cumplen los requisitos de admisión y formalizan su matrícula. Tienen derecho a recibir docencia de calidad, participar en los organismos de cogobierno (33.33 % en los claustros y consejos), optar por becas y servicios de bienestar estudiantil, y el deber de respetar el Estatuto y preservar el patrimonio universitario."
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
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectConversationalIntent(message) {
  const norm = normalizeText(message);

  if (/^(hola|buenas|buenos dias|buenas tardes|buenas noches|saludos|hey|que tal|klk)(\s|$)/.test(norm)) {
    return (
      "¡Hola! Qué gusto saludarte. Estoy listo para ayudarte con cualquier consulta sobre el Estatuto Orgánico de la UASD.\n\n" +
      "Puedes preguntarme sobre:\n" +
      "• Qué es la UASD, su misión y autonomía\n" +
      "• Autoridades y organismos (Rector, Vicerrectores, Consejo Universitario, Claustro)\n" +
      "• Facultades, Escuelas, profesores y derechos estudiantiles"
    );
  }

  if (/(quien eres|que eres|como funcionas|que puedes hacer|ayuda|help|para que sirves)/.test(norm)) {
    return (
      "Soy el Asistente Inteligente del Estatuto Orgánico de la Universidad Autónoma de Santo Domingo (UASD). " +
      "Analizo tu consulta en lenguaje natural y busco los artículos y disposiciones relevantes dentro del Estatuto Orgánico. " +
      "Escribe cualquier tema o haz clic en una pregunta sugerida del panel izquierdo."
    );
  }

  if (/^(gracias|muchas gracias|te lo agradezco|excelente|perfecto|genial)(\s|$)/.test(norm)) {
    return "¡Con mucho gusto! Si tienes otra duda sobre el Estatuto Orgánico de la UASD, escríbela cuando quieras.";
  }

  if (/^(adios|hasta luego|nos vemos|bye|chao)(\s|$)/.test(norm)) {
    return "¡Hasta pronto! Aquí estaré disponible cuando necesites consultar nuevamente el Estatuto Orgánico de la UASD.";
  }

  return null;
}

function expandQueryTerms(normQuery) {
  const synonymMap = {
    uasd: ["uasd", "universidad", "autonoma", "santo", "domingo", "primada", "mision", "naturaleza"],
    historia: ["historia", "fundacion", "1538", "primada", "naturaleza", "origen"],
    elecciones: ["eleccion", "elecciones", "votacion", "claustro", "rector", "vicerrectores", "periodo"],
    votar: ["eleccion", "claustro", "cogobierno", "representacion"],
    autoridades: ["autoridades", "rector", "vicerrectores", "consejo", "decano", "claustro"],
    maestros: ["profesor", "profesores", "docente", "catedra", "academico"],
    profesores: ["profesor", "profesores", "docente", "catedra", "academico"],
    alumnos: ["estudiante", "estudiantes", "matricula", "derechos", "deberes", "cogobierno"],
    estudiantes: ["estudiante", "estudiantes", "matricula", "derechos", "deberes", "cogobierno"],
    carreras: ["facultad", "facultades", "escuela", "escuelas", "docencia"],
    bienestar: ["bienestar", "becas", "servicios", "salud", "orientacion", "estudiantes"]
  };

  const stopWords = new Set([
    "cual", "cuales", "como", "quien", "quienes", "que", "es", "son", "los", "las",
    "del", "de", "la", "el", "en", "y", "o", "para", "con", "una", "uno", "sobre",
    "estatuto", "organico", "esta", "estan", "por", "me", "puedes", "decir", "explicar"
  ]);

  const rawWords = normQuery.split(" ").filter(Boolean);
  const meaningful = rawWords.filter((w) => w.length > 2 && !stopWords.has(w));
  const baseTerms = meaningful.length > 0 ? meaningful : rawWords.filter((w) => w.length > 1);
  const expanded = new Set(baseTerms);

  baseTerms.forEach((term) => {
    if (synonymMap[term]) {
      synonymMap[term].forEach((syn) => expanded.add(syn));
    }
    if (term.endsWith("es") && term.length > 4) expanded.add(term.slice(0, -2));
    else if (term.endsWith("s") && term.length > 3) expanded.add(term.slice(0, -1));
  });

  return Array.from(expanded);
}

function extractSectionsFromJson(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item, idx) => ({
      title: item.titulo || item.articulo || item.title || `Sección ${idx + 1}`,
      keywords: item.palabras_clave || item.keywords || [],
      content: item.contenido || item.texto || item.content || JSON.stringify(item)
    }));
  }
  const list = raw.secciones || raw.articulos || raw.capitulos || raw.data || [];
  if (Array.isArray(list) && list.length > 0) {
    return list.map((item, idx) => ({
      title: item.titulo || item.articulo || item.title || `Sección ${idx + 1}`,
      keywords: item.palabras_clave || item.keywords || [],
      content: item.contenido || item.texto || item.content || JSON.stringify(item)
    }));
  }
  return Object.entries(raw)
    .filter(([k]) => k !== "preguntas_sugeridas")
    .map(([key, val]) => ({
      title: key.replace(/_/g, " "),
      keywords: [],
      content: typeof val === "string" ? val : JSON.stringify(val, null, 2)
    }));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 2500) {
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
  let loadedFromJson = [];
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
          loadedFromJson = parsed;
          break;
        }
      }
    }
  } catch (_) {}

  corpusSections = [...loadedFromJson, ...EMBEDDED_STATUTE_FALLBACK];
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
    const socialReply = detectConversationalIntent(message);
    if (socialReply) {
      return { reply: socialReply, sectionsMatched: 0 };
    }

    await initBackendEmulator();

    const normMsg = normalizeText(message);
    const prevUserMsg = [...history]
      .reverse()
      .find((m) => m.role === "user" && !detectConversationalIntent(m.content))?.content || "";

    const combinedQuery =
      normMsg.split(" ").length <= 2 && prevUserMsg && !normMsg.includes("uasd")
        ? `${normalizeText(prevUserMsg)} ${normMsg}`
        : normMsg;

    const terms = expandQueryTerms(combinedQuery);

    const scored = corpusSections
      .map((sec) => {
        const normTitle = normalizeText(sec.title);
        const normBody = normalizeText(sec.content);
        const normKeys = normalizeText((sec.keywords || []).join(" "));
        let score = 0;

        if (normKeys.includes(normMsg) || normTitle.includes(normMsg)) {
          score += 8;
        }

        for (const t of terms) {
          if (normKeys.includes(t)) score += 4;
          if (normTitle.includes(t)) score += 3;
          if (normBody.includes(t)) score += 1;
        }
        return { ...sec, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score);

    const uniqueTop = [];
    const seenTitles = new Set();
    for (const item of scored) {
      const key = normalizeText(item.title);
      if (!seenTitles.has(key)) {
        seenTitles.add(key);
        uniqueTop.push(item);
      }
      if (uniqueTop.length === 3) break;
    }

    if (uniqueTop.length === 0) {
      return {
        reply:
          "No encontré una disposición específica con esas palabras exactas en el Estatuto Orgánico. " +
          "Intenta reformular tu pregunta o consulta sobre temas como: naturaleza y misión de la UASD, Rector, Vicerrectores, Consejo Universitario, Claustro Mayor, Facultades, profesores o estudiantes.",
        sectionsMatched: 0
      };
    }

    return {
      reply: uniqueTop.map((item) => `• ${item.title}\n${item.content}`).join("\n\n"),
      sectionsMatched: uniqueTop.length
    };
  }
};

async function apiRequest(endpoint, options = {}) {
  if (endpoint === "/api/chat" && options.body) {
    try {
      const parsedBody = JSON.parse(options.body);
      const socialReply = detectConversationalIntent(parsedBody.message || "");
      if (socialReply) {
        return { reply: socialReply, sectionsMatched: 0 };
      }
    } catch (_) {}
  }

  if (!useEmulatedBackend) {
    try {
      const res = await fetchWithTimeout(endpoint, options, 4000);
      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("application/json")) {
        const data = await res.json();
        if (
          endpoint === "/api/chat" &&
          typeof data.reply === "string" &&
          data.reply.toLowerCase().includes("no encontré coincidencias")
        ) {
          const body = JSON.parse(options.body || "{}");
          return localBackendEmulator.chat(body.message || "", body.history || []);
        }
        return data;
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
