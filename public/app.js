const STORAGE_KEY = "uasd_estatuto_chat_history_v1";

const suggestedListEl = document.getElementById("suggestedQuestionsList");
const chatMessagesEl = document.getElementById("chatMessages");
const chatFormEl = document.getElementById("chatForm");
const questionInputEl = document.getElementById("questionInput");
const sendBtnEl = document.getElementById("sendBtn");
const clearHistoryBtnEl = document.getElementById("clearHistoryBtn");
const statusBarEl = document.getElementById("statusBar");

let history = cargarHistorial();
let isSending = false;

function cargarHistorial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function guardarHistorial() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignorar errores de cuota de almacenamiento del navegador
  }
}

function agregarMensaje(role, text, persist = true) {
  const item = {
    role,
    text,
    timestamp: new Date().toLocaleTimeString("es-DO", {
      hour: "2-digit",
      minute: "2-digit"
    })
  };

  if (persist) {
    history.push(item);
    guardarHistorial();
  }

  renderizarMensaje(item);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

function renderizarMensaje(item) {
  const bubble = document.createElement("div");
  bubble.className = `message ${item.role}`;

  const meta = document.createElement("span");
  meta.className = "message-meta";
  meta.textContent =
    item.role === "user"
      ? `Tú • ${item.timestamp || ""}`
      : `Asistente UASD • ${item.timestamp || ""}`;

  const body = document.createElement("div");
  body.textContent = item.text;

  bubble.appendChild(meta);
  bubble.appendChild(body);
  chatMessagesEl.appendChild(bubble);
}

function renderizarConversacionInicial() {
  chatMessagesEl.innerHTML = "";

  if (history.length === 0) {
    agregarMensaje(
      "assistant",
      "Hola. Soy el chatbot de consulta del Estatuto Orgánico de la UASD. Escribe una pregunta o selecciona cualquiera de las preguntas sugeridas.",
      false
    );
    return;
  }

  for (const item of history) {
    renderizarMensaje(item);
  }
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
}

async function cargarEstadoYConsultas() {
  try {
    const [healthRes, preguntasRes] = await Promise.all([
      fetch("/api/health"),
      fetch("/api/preguntas")
    ]);

    if (healthRes.ok) {
      const health = await healthRes.json();
      statusBarEl.textContent = health.aiConfigured
        ? `IA activa (${health.model}) • Fuente: Estatuto Orgánico UASD`
        : "Modo respaldo local activo (configura GEMINI_API_KEY en .env para IA en nube)";
    }

    if (preguntasRes.ok) {
      const data = await preguntasRes.json();
      renderizarPreguntasSugeridas(data.preguntasSugeridas || []);
    }
  } catch {
    statusBarEl.textContent = "Verifica que el servidor Node.js esté iniciado en el puerto configurado.";
  }
}

function renderizarPreguntasSugeridas(preguntas) {
  suggestedListEl.innerHTML = "";
  for (const pregunta of preguntas) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "suggestion-chip";
    btn.textContent = pregunta;
    btn.addEventListener("click", () => {
      if (!isSending) {
        enviarPregunta(pregunta);
      }
    });
    suggestedListEl.appendChild(btn);
  }
}

async function enviarPregunta(texto) {
  const pregunta = texto.trim();
  if (!pregunta || isSending) return;

  isSending = true;
  sendBtnEl.disabled = true;
  questionInputEl.value = "";

  const historialPrevio = [...history];
  agregarMensaje("user", pregunta, true);

  const typingBubble = document.createElement("div");
  typingBubble.className = "message assistant";
  typingBubble.textContent = "Consultando el Estatuto Orgánico de la UASD...";
  chatMessagesEl.appendChild(typingBubble);
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: pregunta,
        history: historialPrevio
      })
    });

    const data = await response.json();
    typingBubble.remove();

    if (!response.ok) {
      agregarMensaje(
        "assistant",
        data.error || "No fue posible procesar tu consulta en este momento.",
        true
      );
      return;
    }

    agregarMensaje("assistant", data.reply, true);
  } catch {
    typingBubble.remove();
    agregarMensaje(
      "assistant",
      "Error de conexión con el servidor. Intenta nuevamente en unos segundos.",
      true
    );
  } finally {
    isSending = false;
    sendBtnEl.disabled = false;
    questionInputEl.focus();
  }
}

chatFormEl.addEventListener("submit", (event) => {
  event.preventDefault();
  enviarPregunta(questionInputEl.value);
});

clearHistoryBtnEl.addEventListener("click", () => {
  history = [];
  guardarHistorial();
  renderizarConversacionInicial();
});

renderizarConversacionInicial();
cargarEstadoYConsultas();
