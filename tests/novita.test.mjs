// Le novità (riquadro dopo l'aggiornamento) devono esserci per la versione che esce e parlare di pulsanti e capitoli veri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import NOVITA from "../app/src/novita.js";
import GUIDA from "../app/src/guida.js";
import { controllaNovita } from "../app/src/novita/novita.js";

const leggi = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("novità scritte per la versione in uscita, capitoli della guida esistenti", () => {
  assert.deepEqual(controllaNovita(NOVITA, { versione: JSON.parse(leggi("../package.json")).version, guida: GUIDA }), []);
});

test("i pulsanti citati nelle novità esistono nell'interfaccia", () => {
  const sorgenti = readdirSync(new URL("../app/src/", import.meta.url), { recursive: true })
    .filter((f) => /\.jsx?$/.test(f) && !["guida.js", "novita.js"].includes(f)).map((f) => leggi("../app/src/" + f)).join("\n");
  const esempi = new Set(["1.250,50", "€ 14,50"]);
  const mancanti = NOVITA.flatMap((r) => r.voci).flatMap((v) => [...`${v.titolo} ${v.testo}`.matchAll(/«([^»]+)»/g)].map((m) => m[1]))
    .filter((nome) => !esempi.has(nome) && !sorgenti.includes(nome));
  assert.deepEqual(mancanti, []);
});
