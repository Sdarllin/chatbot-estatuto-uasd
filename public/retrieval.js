/*
 * Motor de recuperación léxico del Estatuto Orgánico de la UASD.
 * Módulo UMD: lo usan tanto server.js (require) como el navegador (window.Retrieval),
 * de modo que la lógica de búsqueda vive en un solo lugar.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Retrieval = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const NO_MATCH_MESSAGE =
    "No encontré coincidencias directas para esa consulta en el Estatuto Orgánico. " +
    "Prueba con palabras clave como Rector, Vicerrectores, Consejo Universitario, Claustro Mayor, " +
    "Facultades, Profesores o Estudiantes.";

  function normalizeText(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function wordCount(norm) {
    return norm ? norm.split(" ").length : 0;
  }

  // Coincidencia por inicio de palabra: "decan" encuentra "decano", "decanos" y "decanatos".
  function hasWordPrefix(haystack, term) {
    return (" " + haystack).includes(" " + term);
  }

  function hasPhrase(haystack, phrase) {
    return (" " + haystack + " ").includes(" " + phrase + " ");
  }

  function detectConversationalIntent(message) {
    const norm = normalizeText(message);
    const words = wordCount(norm);

    if (words <= 4 && /^(hola|buenas|buenos dias|buenas tardes|buenas noches|saludos|hey|que tal|klk)(\s|$)/.test(norm)) {
      return (
        "¡Hola! Qué gusto saludarte. Soy el asistente del Estatuto Orgánico de la UASD.\n\n" +
        "Puedes preguntarme sobre:\n" +
        "• Qué es la UASD, su misión y autonomía\n" +
        "• Autoridades y organismos (Rector, Vicerrectores, Consejo Universitario, Claustro)\n" +
        "• Facultades, Escuelas, profesores y derechos estudiantiles"
      );
    }
    if (words <= 6 && /\b(quien eres|que eres|como funcionas|que puedes hacer|ayuda|help|para que sirves)\b/.test(norm)) {
      return (
        "Soy el Asistente Inteligente del Estatuto Orgánico de la Universidad Autónoma de Santo Domingo (UASD). " +
        "Busco los artículos relevantes del Estatuto y respondo con base en ellos. " +
        "Escribe cualquier consulta o selecciona una pregunta sugerida."
      );
    }
    if (words <= 5 && /^(gracias|muchas gracias|te lo agradezco|excelente|perfecto|genial)(\s|$)/.test(norm)) {
      return "¡Con mucho gusto! Si tienes otra consulta sobre el Estatuto Orgánico de la UASD, escríbela aquí.";
    }
    if (words <= 4 && /^(adios|hasta luego|nos vemos|bye|chao)(\s|$)/.test(norm)) {
      return "¡Hasta pronto! Aquí estaré cuando necesites consultar el Estatuto Orgánico de la UASD.";
    }
    return null;
  }

  const SYNONYMS = {
    historia: ["fundacion", "1538", "origen"],
    elige: ["eleccion", "elegir", "elegido", "votacion"],
    elegir: ["eleccion", "elegido", "votacion"],
    elegido: ["eleccion", "elegir", "votacion"],
    votar: ["eleccion", "votacion"],
    elecciones: ["eleccion", "votacion"],
    dura: ["duracion", "periodo", "mandato"],
    duracion: ["periodo", "mandato"],
    mandato: ["periodo", "reeleccion"],
    reelegir: ["reeleccion"],
    reelegirse: ["reeleccion"],
    maestros: ["profesor", "docente"],
    profesores: ["docente", "catedra"],
    docentes: ["profesor", "catedra"],
    alumnos: ["estudiante", "matricula"],
    estudiantes: ["matricula"],
    carreras: ["escuela", "docencia"],
    dinero: ["ingresos", "presupuesto"],
    financiamiento: ["ingresos", "presupuesto"],
    sueldo: ["sueldos"],
    ascender: ["ascenso", "promocion"],
    ascenso: ["promocion"],
    inscribirse: ["inscripcion", "matricula", "admision", "bachiller"],
    admision: ["inscripcion", "bachiller"],
    sanciones: ["disciplina", "expulsion", "suspension"],
    castigos: ["sanciones", "expulsion"],
    escudo: ["emblema", "simbolos"],
    colores: ["azul", "blanco"],
    policia: ["fuerza", "fuero"],
    mision: ["proposito"],
    vision: ["futuro", "excelencia"]
  };

  const STOP_WORDS = new Set([
    "cual", "cuales", "como", "quien", "quienes", "que", "es", "son", "los", "las", "del", "de", "la", "el",
    "en", "y", "o", "u", "para", "con", "una", "uno", "un", "unos", "unas", "sobre", "esta", "estan", "por",
    "me", "puedes", "decir", "explicar", "explica", "dime", "se", "al", "su", "sus", "ser", "hay", "tiene",
    "tienen", "puede", "pueden", "cada", "cuanto", "cuantos", "cuantas", "cuando", "donde", "segun", "entre",
    "mas", "menos", "tambien", "debe", "deben", "existe", "existen", "hace", "hacen", "funciona", "funcionan",
    "significa", "estatuto", "organico", "hola", "buenas", "buenos", "dias", "tardes", "noches", "saludos",
    "hey", "favor", "quiero", "saber", "necesito", "sobre", "todo", "toda", "todos", "todas", "este", "ese",
    "como", "lo", "le", "les", "a", "ha", "han", "fue", "era", "nos", "mi", "tu", "ante", "bajo", "desde"
  ]);

  // Términos tan genéricos que, si hay otros, solo meten ruido (casi todo el Estatuto trata de la UASD).
  const GENERIC_TERMS = new Set(["uasd"]);

  function addTerm(map, term, weight) {
    if (!term || term.length < 3) return;
    if (!map.has(term) || map.get(term) < weight) map.set(term, weight);
  }

  /** Devuelve [{ term, weight }] a partir de una consulta ya normalizada. */
  function expandQueryTerms(normQuery, baseWeight) {
    const w0 = typeof baseWeight === "number" ? baseWeight : 1;
    const raw = normQuery.split(" ").filter(Boolean);
    const meaningful = raw.filter((w) => w.length > 2 && !STOP_WORDS.has(w));
    const strong = meaningful.filter((w) => !GENERIC_TERMS.has(w));
    const base = strong.length > 0 ? strong : meaningful;

    const terms = new Map();
    base.forEach((t) => {
      addTerm(terms, t, w0);
      if (t.endsWith("es") && t.length > 4) addTerm(terms, t.slice(0, -2), w0 * 0.9);
      else if (t.endsWith("s") && t.length > 3) addTerm(terms, t.slice(0, -1), w0 * 0.9);
      if (t.length >= 7) {
        const stem = t.slice(0, Math.max(6, t.length - 2));
        if (stem.length < t.length) addTerm(terms, stem, w0 * 0.7);
      }
      (SYNONYMS[t] || []).forEach((syn) => addTerm(terms, syn, w0 * 0.6));
    });

    return Array.from(terms, ([term, weight]) => ({ term, weight }));
  }

  /** Quita del historial el mensaje actual (el cliente lo incluye al final) y devuelve el último turno de usuario previo. */
  function findPreviousUserMessage(history, normCurrent) {
    const list = (Array.isArray(history) ? history : []).filter(
      (m) => m && typeof m.content === "string" && m.content.trim()
    );
    for (let i = list.length - 1; i >= 0; i--) {
      const m = list[i];
      if (m.role !== "user") continue;
      const norm = normalizeText(m.content);
      if (norm === normCurrent) continue; // es el mensaje actual
      if (detectConversationalIntent(m.content)) continue;
      return m.content;
    }
    return "";
  }

  function scoreSection(section, normQuery, terms) {
    const normTitle = normalizeText(section.titulo);
    const normBody = normalizeText(section.contenido);
    const keys = (section.palabras_clave || []).map(normalizeText).filter(Boolean);
    const normKeys = keys.join(" ");
    let score = 0;

    for (const key of keys) {
      if (key.length >= 4 && hasPhrase(normQuery, key)) score += 6;
    }
    for (const { term, weight } of terms) {
      if (hasWordPrefix(normKeys, term)) score += 4 * weight;
      if (hasWordPrefix(normTitle, term)) score += 3 * weight;
      if (hasWordPrefix(normBody, term)) score += 1 * weight;
    }
    return score;
  }

  /**
   * Devuelve las secciones más pertinentes (máx. `max`), ordenadas por puntaje.
   * Alias en español usado en la documentación técnica: recuperarContextoEstatuto.
   */
  function recuperarContextoEstatuto(message, history, sections, max) {
    const limit = typeof max === "number" ? max : 3;
    const normMsg = normalizeText(message);
    if (!normMsg || !Array.isArray(sections)) return [];

    const currentTerms = expandQueryTerms(normMsg, 1);
    const terms = new Map(currentTerms.map((t) => [t.term, t.weight]));

    const isFollowUp = wordCount(normMsg) <= 2 || /^y\s/.test(normMsg);
    if (isFollowUp) {
      const prev = findPreviousUserMessage(history, normMsg);
      if (prev) {
        expandQueryTerms(normalizeText(prev), 0.5).forEach(({ term, weight }) => addTerm(terms, term, weight));
      }
    }

    const termList = Array.from(terms, ([term, weight]) => ({ term, weight }));
    if (termList.length === 0) return [];

    const scored = sections
      .map((sec) => ({ sec, score: scoreSection(sec, normMsg, termList) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);

    if (scored.length === 0) return [];
    const minScore = Math.max(2, scored[0].score * 0.35);
    return scored
      .filter((x) => x.score >= minScore)
      .slice(0, limit)
      .map((x) => Object.assign({}, x.sec, { score: Math.round(x.score * 100) / 100 }));
  }

  /** Respuesta de respaldo (sin IA), construida directamente con las secciones recuperadas. */
  function generarRespuestaLocal(sections) {
    if (!sections || sections.length === 0) return NO_MATCH_MESSAGE;
    return sections.map((s) => `• ${s.titulo}\n${s.contenido}`).join("\n\n");
  }

  return {
    NO_MATCH_MESSAGE,
    normalizeText,
    detectConversationalIntent,
    expandQueryTerms,
    recuperarContextoEstatuto,
    generarRespuestaLocal
  };
});
