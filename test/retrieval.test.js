const test = require("node:test");
const assert = require("node:assert/strict");
const Retrieval = require("../public/retrieval.js");
const data = require("../data/estatuto_uasd.json");

const { recuperarContextoEstatuto, detectConversationalIntent, NO_MATCH_MESSAGE } = Retrieval;
const sections = data.secciones;

// Para cada pregunta sugerida (mismo orden que en el JSON), fragmento del título que debe quedar en primer lugar.
const EXPECTED_TOP = [
  "Artículos 1-3", "Artículo 7:", "Artículo 8:", "Artículo 9:", "Artículos 4-6",
  "Artículo 13:", "Artículos 14-15", "Artículos 16-19", "Artículos 25-26", "Artículo 28:",
  "Artículos 29-30", "Artículos 32-33", "Artículo 34:", "Cómo se elige al Rector", "Artículos 35 y 39",
  "Artículos 36-37", "Artículo 38:", "Artículos 39-41", "Artículos 44-48", "Gobierno de las Facultades",
  "Artículos 57-60", "Artículo 61:", "Artículo 63:", "Artículos 64-70", "Artículos 71-76",
  "Artículos 91-92", "Artículos 90 y 93-96", "Artículos 97-99", "Artículos 100-101", "Artículos 102-103",
  "Artículos 104-108", "Artículos 109-110", "Artículos 111-115", "Artículos 116-117", "Artículos 118-127"
];

test("el JSON tiene 35 preguntas sugeridas y todas tienen resultado esperado", () => {
  assert.equal(data.preguntas_sugeridas.length, 35);
  assert.equal(EXPECTED_TOP.length, data.preguntas_sugeridas.length);
});

data.preguntas_sugeridas.forEach((q, i) => {
  test(`pregunta sugerida #${i + 1} recupera la sección correcta: ${q}`, () => {
    const top = recuperarContextoEstatuto(q, [], sections);
    assert.ok(top.length > 0, "debe haber resultados");
    assert.ok(
      top[0].titulo.includes(EXPECTED_TOP[i]),
      `esperaba "${EXPECTED_TOP[i]}" primero, obtuve "${top[0].titulo}"`
    );
  });
});

test("preguntas con dos temas traen ambas secciones", () => {
  const menor = recuperarContextoEstatuto("¿Cómo está integrado el Claustro Menor y qué atribuciones tiene?", [], sections);
  assert.ok(menor.some((s) => s.titulo.includes("Artículo 31:")));
  const vice = recuperarContextoEstatuto("¿Cuáles son las funciones de los Vicerrectores?", [], sections);
  assert.ok(vice.some((s) => s.titulo.includes("Artículos 42-43")));
});

test("'Profesor Ayudante' no se confunde con una petición de ayuda", () => {
  assert.equal(detectConversationalIntent("¿Qué es un Profesor Ayudante?"), null);
  assert.ok(detectConversationalIntent("ayuda"));
});

test("un saludo seguido de una pregunta se responde con la pregunta", () => {
  assert.equal(detectConversationalIntent("Hola, ¿cuáles son los requisitos para ser Rector?"), null);
  const top = recuperarContextoEstatuto("Hola, ¿cuáles son los requisitos para ser Rector?", [], sections);
  assert.ok(top[0].titulo.includes("Artículos 35 y 39"));
  assert.ok(detectConversationalIntent("Hola"));
});

test("el seguimiento usa la pregunta anterior aunque el historial incluya el mensaje actual", () => {
  const history = [
    { role: "user", content: "¿Cuáles son los requisitos para ser Decano?" },
    { role: "assistant", content: "..." },
    { role: "user", content: "¿Y las atribuciones?" } // el cliente envía también el mensaje actual
  ];
  const top = recuperarContextoEstatuto("¿Y las atribuciones?", history, sections);
  assert.ok(top[0].titulo.includes("Artículo 61:"), `obtuve "${top[0].titulo}"`);
});

test("'UASD' en la pregunta no desplaza al tema real", () => {
  const top = recuperarContextoEstatuto("¿Cómo se elige al Rector de la UASD?", [], sections);
  assert.ok(top[0].titulo.includes("Cómo se elige al Rector"));
});

test("consultas fuera de tema no devuelven secciones", () => {
  assert.deepEqual(recuperarContextoEstatuto("receta de pizza con queso", [], sections), []);
  assert.deepEqual(recuperarContextoEstatuto("", [], sections), []);
  assert.equal(Retrieval.generarRespuestaLocal([]), NO_MATCH_MESSAGE);
});

test("el historial mal formado no rompe la búsqueda", () => {
  assert.doesNotThrow(() => recuperarContextoEstatuto("rector", "no-es-array", sections));
  assert.doesNotThrow(() => recuperarContextoEstatuto("rector", [null, 5, {}], sections));
});

test("los grupos del índice cubren exactamente las 35 preguntas sugeridas", () => {
  const fromGroups = data.grupos.flatMap((g) => g.preguntas);
  assert.equal(fromGroups.length, 35);
  assert.deepEqual([...fromGroups].sort(), [...data.preguntas_sugeridas].sort());
});
