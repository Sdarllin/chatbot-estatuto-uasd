"use strict";
const fs = require("fs");

// Carga mínima de .env (sin dependencias). Las variables ya definidas en el entorno tienen prioridad.
function loadEnvFile(file) {
  try {
    const raw = fs.readFileSync(file, "utf-8");
    raw.split(/\r?\n/).forEach((line) => {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!m) return;
      const value = m[2].replace(/^(['"])(.*)\1$/, "$2");
      if (process.env[m[1]] === undefined) process.env[m[1]] = value;
    });
  } catch (_) {
    /* .env es opcional */
  }
}

module.exports = { loadEnvFile };
