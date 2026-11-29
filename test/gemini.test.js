const test = require("node:test");
const assert = require("node:assert/strict");
const { consultarGemini, buildContents, sanitizeHistory } = require("../lib/gemini.js");

const sections = [{ titulo: "Artículo 9: Valores", contenido: "Diez valores." }];

function okFetch(text, capture) {
  return async (url, options) => {
    if (capture) Object.assign(capture, { url, options, body: JSON.parse(options.body) });
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) };
  };
}

test("envía la solicitud correcta a Gemini y devuelve el texto", async () => {
  const cap = {};
  const reply = await consultarGemini({
    apiKey: "KEY", model: "gemini-2.5-flash", question: "¿Valores?", history: [], sections, fetchImpl: okFetch("Respuesta", cap)
  });
  assert.equal(reply, "Respuesta");
  assert.match(cap.url, /models\/gemini-2\.5-flash:generateContent$/);
  assert.equal(cap.options.headers["x-goog-api-key"], "KEY");
  assert.ok(!cap.url.includes("KEY"), "la clave no debe ir en la URL");
  assert.equal(cap.body.generationConfig.temperature, 0.2);
  assert.deepEqual(cap.body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.ok(cap.body.systemInstruction.parts[0].text.includes("Estatuto"));
  const last = cap.body.contents[cap.body.contents.length - 1];
  assert.equal(last.role, "user");
  assert.ok(last.parts[0].text.includes("Artículo 9: Valores"));
  assert.ok(last.parts[0].text.includes("¿Valores?"));
});

test("los turnos enviados alternan user/model y empiezan con user", () => {
  const history = [
    { role: "assistant", content: "bienvenida" },
    { role: "user", content: "a" },
    { role: "user", content: "b" },
    { role: "assistant", content: "c" },
    { role: "user", content: "pregunta sin responder" }
  ];
  const contents = buildContents(history, "ahora", sections);
  assert.equal(contents[0].role, "user");
  contents.forEach((c, i) => {
    if (i > 0) assert.notEqual(c.role, contents[i - 1].role);
  });
  assert.equal(contents[contents.length - 1].role, "user");
  assert.equal(contents[0].parts[0].text, "a\nb");
});

test("sanitizeHistory descarta entradas inválidas y acota el largo", () => {
  const out = sanitizeHistory([null, { role: "system", content: "x" }, { role: "user", content: "y".repeat(5000) }, { role: "user", content: "  " }]);
  assert.equal(out.length, 1);
  assert.ok(out[0].content.length <= 1200);
  assert.deepEqual(sanitizeHistory("no"), []);
});

test("falla con error claro si Gemini responde con error HTTP", async () => {
  const fetchImpl = async () => ({ ok: false, status: 429, text: async () => "cuota" });
  await assert.rejects(() => consultarGemini({ apiKey: "K", question: "q", history: [], sections, fetchImpl }), /429/);
});

test("falla si la respuesta viene vacía o no hay clave", async () => {
  const empty = async () => ({ ok: true, status: 200, json: async () => ({ candidates: [] }) });
  await assert.rejects(() => consultarGemini({ apiKey: "K", question: "q", history: [], sections, fetchImpl: empty }), /vacía/);
  await assert.rejects(() => consultarGemini({ apiKey: "", question: "q", history: [], sections }), /GEMINI_API_KEY/);
});

test("los modelos 3.x no reciben thinkingBudget", async () => {
  const cap = {};
  await consultarGemini({ apiKey: "K", model: "gemini-3.5-flash", question: "q", history: [], sections, fetchImpl: okFetch("ok", cap) });
  assert.equal(cap.body.generationConfig.thinkingConfig, undefined);
});

test("si un modelo no existe (404) se prueba el siguiente y se recuerda el que funcionó", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    if (url.includes("modelo-viejo")) return { ok: false, status: 404, text: async () => "not found" };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: "listo" }] } }] }) };
  };
  const args = { apiKey: "K", model: "modelo-viejo,modelo-nuevo", question: "q", history: [], sections, fetchImpl };
  assert.equal(await consultarGemini(args), "listo");
  assert.equal(calls.length, 2);
  calls.length = 0;
  assert.equal(await consultarGemini(args), "listo");
  assert.equal(calls.length, 1, "la segunda vez va directo al modelo que funcionó");
  assert.match(calls[0], /modelo-nuevo/);
});

test("una clave inválida (400) no prueba otros modelos", async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return { ok: false, status: 400, text: async () => "API key not valid" }; };
  await assert.rejects(() => consultarGemini({ apiKey: "mala", model: "a,b,c", question: "q", history: [], sections, fetchImpl }), /400/);
  assert.equal(calls, 1);
});
