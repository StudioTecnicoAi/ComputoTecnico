// PDF del computo: prezzi e importi restano su una riga (app/src/esporta/pdf.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { generaPdf } from "../app/src/esporta/pdf.js";
import { ASPETTO_BASE, num } from "../app/src/esporta/modello.js";
import { calcola, totale } from "../app/src/calc.js";

// i caratteri dell'app si leggono dal disco invece che dal sito
globalThis.fetch = async (u) => ({ ok: true, arrayBuffer: async () => { const b = await readFile(new URL("../app/" + u, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); } });

const voce = (id, prezzo, lung) => ({ id, cat: "IMPIANTI", tariffa: "03.01.a", descrizione: "Rifacimento impianto idrico-sanitario bagno completo di 4 apparecchi", um: "corpo", prezzo, misure: [{ desc: "bagno", par: 1, lung }] });
const COMPUTO = { titolo_lavori: "LAVORI A MISURA", intestazione: { oggetto: "Bagno Mario Rossi" }, riepilogo: ["categorie"], sal: [{ data: "01/12/2026" }], voci: [voce("v1", 3250, 1), voce("v2", 1234.56, 1568.23), voce("v3", 48.75, 12500.5)] };

async function testi(aspetto) {
  const { pdf } = await generaPdf(COMPUTO, { ...ASPETTO_BASE, ...aspetto });
  const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise;
  const out = [];
  for (let p = 1; p <= doc.numPages; p++) for (const x of (await (await doc.getPage(p)).getTextContent()).items) out.push({ t: x.str.trim(), x0: x.transform[4], x1: x.transform[4] + x.width, y: Math.round(x.transform[5]), p, larga: (await doc.getPage(p)).view[2] });
  return out;
}

for (const [nome, a] of [["predefinito", {}], ["corpo 11 e margini 25 mm", { dimensione: 11, margine: 25 }], ["Helvetica orizzontale", { carattere: "helvetica", carattere_titoli: "helvetica", orientamento: "orizzontale" }]]) {
  test("prezzi da 1.000 in su e totali non vanno a capo: " + nome, async () => {
    const tt = await testi(a);
    const interi = new Set(tt.map((x) => x.t));
    const rs = calcola(COMPUTO);
    for (const r of rs) for (const v of [r.quantita, r.v.prezzo, r.importo]) assert.ok(interi.has(num(v)), "manca " + num(v));
    assert.ok(tt.filter((x) => x.t === "€ " + num(totale(rs))).length >= 2, "totale su una riga in copertina e nel computo");
    // niente numeri uno sopra l'altro né fuori dalla pagina
    const cifre = tt.filter((x) => /^(€ )?-?[\d.]+,\d+$/.test(x.t));
    for (const x of cifre) assert.ok(x.x1 <= x.larga - (a.margine ?? 15) * 2.8 && x.x0 > 0, x.t + " esce dal margine");
    for (const x of cifre) for (const y of cifre) if (x !== y && x.p === y.p && x.y === y.y && x.x0 < y.x0) assert.ok(x.x1 <= y.x0, x.t + " copre " + y.t);
  });
}
