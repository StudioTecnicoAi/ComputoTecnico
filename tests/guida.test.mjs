// La guida (tasto «Guida», docs/GUIDA.md, pagina del sito) deve avere la forma giusta e parlare di pulsanti veri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import GUIDA from "../app/src/guida.js";
import { controllaGuida, testoBlocco } from "../app/src/guida/guida.js";
import { guidaMarkdown } from "../scripts/guida-md.mjs";

test("forma della guida", () => {
  assert.deepEqual(controllaGuida(GUIDA), []);
  const versione = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  assert.equal(GUIDA.versione, versione, "aggiorna la guida (versione e testo) quando cambia la versione del programma");
});

test("docs/GUIDA.md è generata dalla guida (npm run guida)", () => {
  assert.equal(readFileSync(new URL("../docs/GUIDA.md", import.meta.url), "utf8"), guidaMarkdown(GUIDA));
});

test("le immagini della guida esistono in docs/immagini", () => {
  for (const c of GUIDA.capitoli) for (const b of c.blocchi) if (b.immagine) {
    assert.ok(statSync(new URL(`../docs/immagini/ct-${b.immagine}.jpg`, import.meta.url)).isFile(), b.immagine);
  }
});

// i nomi tra « » sono pulsanti e scritte dell'interfaccia: se ne cambi uno nell'app, cambialo anche nella guida
const NON_PULSANTI = new Set([
  "Novità", // in alto nella guida (guida/TastoGuida.jsx)
  "Windows ha protetto il PC", "Chip", "Processore", "è danneggiata", "massetto sabbia cemento", "· regionale",
  "Quadro Economico", "mcpServers", "Provo con il lettore di riserva…", "nel programma sul computer", "ComputoTecnico",
  "DWG ⚠", "Collega il programma", // pagina dell'app online
  "Nota per l'AI su questi elementi", "… su questo elemento", // composti nel codice (disegno.jsx)
]);
const TITOLI = new Set(GUIDA.capitoli.map((c) => c.titolo));
const sorgenti = (dir) => readdirSync(dir, { recursive: true }).filter((f) => /\.(jsx?|cjs)$/.test(f) && !/guida|novita/.test(f)).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
test("i pulsanti citati nella guida esistono nell'interfaccia", () => {
  const tutto = sorgenti(new URL("../app/src/", import.meta.url)) + sorgenti(new URL("../desktop/", import.meta.url));
  const mancanti = [];
  for (const c of GUIDA.capitoli) for (const b of c.blocchi) for (const [, nome] of testoBlocco(b).matchAll(/«([^»]+)»/g)) {
    if (NON_PULSANTI.has(nome) || TITOLI.has(nome) || nome.startsWith("«") || /^(Apri|Metti|Conta|Per|Guarda|qui|cappotto|guarda|Aggiungi il)\b/.test(nome)) continue;
    if (!nome.split("…").every((pezzo) => tutto.includes(pezzo.trim()))) mancanti.push(`${c.id}: «${nome}»`);
  }
  assert.deepEqual(mancanti, []);
});
