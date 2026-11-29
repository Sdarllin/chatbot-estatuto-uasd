const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const questionInput = document.getElementById("questionInput");
const sendBtn = document.getElementById("sendBtn");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");
const suggestedQuestionsList = document.getElementById("suggestedQuestionsList");
const statusBar = document.getElementById("statusBar");

const STORAGE_KEY = "uasd_estatuto_chatbot_history_v1";
const WELCOME_MESSAGE =
  "Hola. Soy el chatbot de consulta del Estatuto Orgánico de la UASD. Escribe una pregunta o selecciona cualquiera de las preguntas sugeridas.";

let chatHistory = [];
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

const FALLBACK_SECTIONS = [
  {
    titulo: "Artículo 1-3: Naturaleza, Definición y Misión de la UASD",
    palabras_clave: ["que es la uasd", "uasd", "universidad", "definicion", "naturaleza", "mision", "autonoma", "primada", "historia"],
    contenido:
      "La Universidad Autónoma de Santo Domingo (UASD) es una institución pública y autónoma de educación superior, heredera de la Universidad Santo Tomás de Aquino (fundada el 28 de octubre de 1538, Primada de América), con personalidad jurídica y patrimonio propio. Su misión es contribuir a elevar los niveles culturales y científicos de la sociedad dominicana mediante la docencia, la investigación científica y la extensión universitaria."
  },
  {
    titulo: "Artículo 4-7: Principios y Fines Institucionales",
    palabras_clave: ["principios", "fines", "objetivos", "valores", "libertad de catedra", "democracia", "autonomia"],
    contenido:
      "La UASD se rige por la autonomía académica, administrativa y financiera, el cogobierno democrático, la libertad de cátedra e investigación, la gratuidad/accesibilidad de la enseñanza superior pública y el compromiso con el desarrollo nacional y la justicia social."
  },
  {
    titulo: "Organismos de Gobierno Universitario",
    palabras_clave: ["gobierno", "organismos", "autoridades", "estructura", "direccion", "cogobierno"],
    contenido:
      "El gobierno de la UASD se ejerce a través de organismos colegiados y unipersonales: el Claustro Mayor, el Claustro Menor, el Consejo Universitario, la Rectoría, las Vicerrectorías, las Asambleas de Facultad, los Consejos Directivos de Facultad, los Decanatos, las Escuelas y los Centros Regionales."
  },
  {
    titulo: "Claustro Mayor y Claustro Menor",
    palabras_clave: ["claustro", "claustro mayor", "claustro menor", "eleccion", "elecciones", "reforma estatuto"],
    contenido:
      "El Claustro Mayor es el máximo organismo de autoridad de la Universidad; le corresponde elegir al Rector y a los Vicerrectores, así como aprobar o modificar el Estatuto Orgánico. El Claustro Menor conoce los informes anuales de gestión y asuntos trascendentes de la vida académica y administrativa."
  },
  {
    titulo: "Consejo Universitario: Integración y Atribuciones",
    palabras_clave: ["consejo universitario", "consejo", "integrantes", "miembros", "reglamentos"],
    contenido:
      "El Consejo Universitario es el órgano superior de gobierno y administración ordinaria, integrado por el Rector (quien lo preside), los Vicerrectores, los Decanos de las Facultades, el Secretario General y las representaciones profesoral (33.33%), estudiantil (33.33%) y de los servidores universitarios."
  },
  {
    titulo: "Rectoría, Vicerrectorías y Requisitos",
    palabras_clave: ["rector", "rectoria", "vicerrector", "vicerrectores", "requisitos rector", "funciones vicerrector"],
    contenido:
      "El Rector es la máxima autoridad ejecutiva y representante legal de la Universidad, elegido por el Claustro Mayor por un período de cuatro años. Para ser Rector o Vicerrector se requiere ser dominicano, estar en pleno ejercicio de los derechos civiles y políticos, poseer título universitario de grado o postgrado y ser profesor titular o adscrito con antigüedad estatutaria. Le asisten los Vicerrectores Docente, de Investigación y Postgrado, de Extensión y Administrativa."
  },
  {
    titulo: "Gobierno de las Facultades y Escuelas",
    palabras_clave: ["facultad", "facultades", "escuela", "escuelas", "decano", "decanos", "director escuela"],
    contenido:
      "Las Facultades agrupan áreas afines del conocimiento y están dirigidas por la Asamblea de Facultad, el Consejo Directivo de Facultad y el Decano. Cada Facultad se divide en Escuelas y Cátedras encargadas de administrar las carreras, planes de estudio y asignaturas."
  },
  {
    titulo: "Personal Académico y Carrera Docente",
    palabras_clave: ["profesor", "profesores", "docente", "docentes", "catedra", "carrera academica", "adscrito", "titular"],
    contenido:
      "El personal académico está integrado por los profesores en sus distintas categorías (ayudante, adscrito, titular, meritísimo y honorario), ingresando por concurso de oposición y gozando de libertad de cátedra y estabilidad conforme al Estatuto y el Reglamento de Carrera Docente."
  },
  {
    titulo: "Estudiantes: Derechos, Deberes y Cogobierno",
    palabras_clave: ["estudiante", "estudiantes", "alumno", "alumnos", "derechos", "deberes", "cogobierno estudiantil", "federacion"],
    contenido:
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

function normalizeText(str) {
  return (str || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function saveHistory() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chatHistory));
  } catch (_) {}
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function appendMessage(sender, text, timestamp = null, persist = false) {
  if (!chatMessages) return;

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
  chatMessages.appendChild(wrapper);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  if (persist) {
    chatHistory.push({
      role: sender === "user" ? "user" : "assistant",
      content: text,
      timestamp: timestamp || new Date().toISOString()
    });
    saveHistory();
  }
}

function renderHistory() {
  if (!chatMessages) return;
  chatMessages.innerHTML = "";
  const saved = loadHistory();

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
  if (!suggestedQuestionsList) return;
  suggestedQuestionsList.innerHTML = "";
  questions.forEach((q) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "suggested-btn";
    btn.textContent = q;
    btn.addEventListener("click", () => {
      if (!questionInput || !chatForm) return;
      questionInput.value = q;
      chatForm.dispatchEvent(new Event("submit"));
    });
    suggestedQuestionsList.appendChild(btn);
  });
}

function searchLocally(query) {
  const normMsg = normalizeText(query);
  const stopWords = new Set([
    "cual", "cuales", "como", "quien", "quienes", "que", "es", "son", "los", "las",
    "del", "de", "la", "el", "en", "y", "o", "para", "con", "una", "uno", "sobre",
    "estatuto", "organico", "esta", "estan", "por"
  ]);

  const rawWords = normMsg.split(" ").filter(Boolean);
  const terms = rawWords.filter((w) => w.length > 2 && !stopWords.has(w));
  const searchTerms = terms.length > 0 ? terms : rawWords;

  const scored = FALLBACK_SECTIONS
    .map((sec) => {
      const normTitle = normalizeText(sec.titulo);
      const normBody = normalizeText(sec.contenido);
      const normKeys = normalizeText(sec.palabras_clave.join(" "));
      let score = 0;

      if (normKeys.includes(normMsg) || normTitle.includes(normMsg)) score += 8;
      for (const t of searchTerms) {
        if (normKeys.includes(t)) score += 4;
        if (normTitle.includes(t)) score += 3;
        if (normBody.includes(t)) score += 1;
      }
      return { ...sec, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    return "No encontré coincidencias directas en el Estatuto Orgánico para esa consulta. Intenta con palabras clave como Rector, Vicerrectores, Consejo Universitario, Claustro Mayor, Facultades, Profesores o Estudiantes.";
  }

  return scored.map((s) => `• ${s.titulo}\n${s.contenido}`).join("\n\n");
}

async function initApp() {
  renderHistory();
  renderSuggestedQuestions(suggestedQuestions);

  try {
    const healthRes = await fetch("/api/health");
    if (!healthRes.ok) throw new Error("Health check failed");
    const healthData = await healthRes.json();

    const qRes = await fetch("/api/preguntas");
    if (qRes.ok) {
      const qData = await qRes.json();
      if (Array.isArray(qData.preguntas) && qData.preguntas.length > 0) {
        suggestedQuestions = qData.preguntas;
        renderSuggestedQuestions(suggestedQuestions);
      }
    }

    if (statusBar) {
      statusBar.textContent = healthData.aiEnabled
        ? "Conectado • Servidor Node.js + IA"
        : "Conectado • Servidor Node.js";
    }
  } catch (_) {
    if (statusBar) {
      statusBar.textContent = "Conectado • Modo consulta local";
    }
  }
}

if (chatForm) {
  chatForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!questionInput) return;

    const message = questionInput.value.trim();
    if (!message) return;

    appendMessage("user", message, new Date().toISOString(), true);
    questionInput.value = "";
    if (sendBtn) sendBtn.disabled = true;

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history: chatHistory.map(({ role, content }) => ({ role, content }))
        })
      });

      const contentType = res.headers.get("content-type") || "";
      if (res.ok && contentType.includes("application/json")) {
        const data = await res.json();
        const reply = data.reply || data.response || searchLocally(message);
        appendMessage("bot", reply, new Date().toISOString(), true);
      } else {
        appendMessage("bot", searchLocally(message), new Date().toISOString(), true);
      }
    } catch (_) {
      appendMessage("bot", searchLocally(message), new Date().toISOString(), true);
    } finally {
      if (sendBtn) sendBtn.disabled = false;
      questionInput.focus();
    }
  });
}

if (clearHistoryBtn) {
  clearHistoryBtn.addEventListener("click", () => {
    chatHistory = [];
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
    if (chatMessages) chatMessages.innerHTML = "";
    appendMessage("bot", WELCOME_MESSAGE, new Date().toISOString(), false);
  });
}

initApp();
