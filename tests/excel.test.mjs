// Excel del computo: formule e rilettura delle modifiche fatte a mano (app/src/esporta/excel.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { generaExcel, leggiExcel } from "../app/src/esporta/excel.js";
import { ASPETTO_BASE } from "../app/src/esporta/modello.js";
import { calcola, totale, normalizza } from "../app/src/calc.js";

const COMPUTO = normalizza({
  tipo: "estimativo", titolo_lavori: "LAVORI A MISURA", intestazione: { oggetto: "Bagno Mario Rossi" }, imprese: ["Impresa A"], supercategorie: [], sottocategorie: [],
  ordine_capitoli: ["DEMOLIZIONI", "MURATURE"], sal: [{ data: "01/12/2026" }],
  voci: [
    { id: "v1", cat: "DEMOLIZIONI", tariffa: "01.01.a", descrizione: "Demolizione di tramezzi\n– fino a 12 cm", um: "mq", prezzo: 18.35, misure: [{ desc: "bagno", par: 1, lung: 4.2, h: "2,5+0,2", sal: [{ par: 1, lung: 4.2, h: 2.7 }] }, { desc: "a dedurre porta", par: -1, lung: 0.8, h: 2.1 }] },
    { id: "v2", cat: "DEMOLIZIONI", tariffa: "01.02.a", descrizione: "Trasporto", um: "mc", prezzo: 40, misure: [{ desc: "macerie", vedi: "v1", h: 0.12 }] },
    { id: "v3", cat: "MURATURE", tariffa: "02.01.a", descrizione: "Punto luce", um: "cad", prezzo: 48.75, impresa: "Impresa A", misure: [{ desc: "bagno", qta: 5 }] },
    { id: "v4", cat: "MURATURE", descrizione: "Da prezzare", um: "corpo", prezzo: null, misure: [{ desc: "", par: 1 }] },
  ],
});
const aspetto = { ...ASPETTO_BASE };
async function apri(c = COMPUTO, a = aspetto) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await generaExcel(c, a)).xlsx);
  const ws = wb.getWorksheet("Computo");
  const riga = (t, da = 1) => { for (let r = da; r <= ws.rowCount; r++) for (let k = 1; k <= 11; k++) if (ws.getRow(r).getCell(k).value === t) return r; throw new Error("manca " + t); };
  const voce = (n) => { for (let r = 6; r <= ws.rowCount; r++) if (ws.getRow(r).getCell(1).value === n) return r; throw new Error("manca voce " + n); };
  return { wb, ws, riga, voce, rileggi: async () => leggiExcel(await wb.xlsx.writeBuffer()) };
}

test("le quantità delle righe di misura sono formule: cambiando una misura cambia il totale", async () => {
  const { ws, voce } = await apri();
  const r = voce(1);
  assert.deepEqual(ws.getCell(`H${r + 1}`).value, { formula: `ROUND(PRODUCT(D${r + 1}:G${r + 1}),2)`, result: 11.34 });
  // «vedi voce» richiama il SOMMANO dell'altra voce, la quantità diretta resta un numero
  const r2 = voce(2), r3 = voce(3);
  assert.equal(ws.getCell(`H${r2 + 1}`).value.formula, `ROUND(PRODUCT(H${r + 3},D${r2 + 1}:G${r2 + 1}),2)`);
  assert.equal(ws.getCell(`H${r3 + 1}`).value, 5);
});

test("l'importo in copertina e il foglio SAL richiamano il foglio Computo", async () => {
  const { wb, voce } = await apri();
  const cop = wb.getWorksheet("Copertina");
  let trovata = null;
  cop.eachRow((row) => row.eachCell((cell) => { if (cell.value?.formula) trovata = cell.value; }));
  assert.match(trovata.formula, /^Computo!\$J\$\d+$/);
  assert.equal(trovata.result, totale(calcola(COMPUTO)));
  const sal = wb.getWorksheet("SAL");
  assert.equal(sal.getCell("E5").value.formula, `Computo!H${voce(1) + 3}`);
  assert.equal(sal.getCell("F5").value.formula, `Computo!I${voce(1) + 3}`);
});

test("super categorie: anche il riepilogo segue il foglio Computo", async () => {
  const c = normalizza({ ...COMPUTO, voci: COMPUTO.voci.map((v, k) => ({ ...v, supcat: k < 2 ? "PIANO TERRA" : "PIANO PRIMO" })) });
  const { wb } = await apri(c);
  const f = [];
  wb.getWorksheet("Riepilogo").getColumn(3).eachCell((cell) => { if (cell.value?.formula?.startsWith("Computo!")) f.push(cell.value.formula); });
  assert.equal(f.length, 2);
});

test("un Excel non toccato si riapre identico", async () => {
  for (const a of [aspetto, { ...aspetto, misure: false }, { ...aspetto, orientamento: "orizzontale", righe_alternate: true }]) {
    const r = await (await apri(COMPUTO, a)).rileggi();
    assert.deepEqual([r.modifiche, r.ignorate], [[], []]);
    assert.deepEqual(r.computo, JSON.parse(JSON.stringify(COMPUTO)));
  }
});

test("prezzo, misure e testi cambiati in Excel tornano nel computo", async () => {
  const { ws, voce, rileggi } = await apri();
  const r = voce(1);
  ws.getCell(`I${r + 3}`).value = 30;
  ws.getCell(`E${r + 1}`).value = 6.2;
  ws.getCell(`C${voce(3)}`).value = "Punto luce doppio";
  ws.getCell(`I${voce(4) + 2}`).value = 100;
  const x = await rileggi();
  assert.equal(x.computo.voci[0].prezzo, 30);
  assert.equal(x.computo.voci[0].misure[0].lung, 6.2);
  assert.equal(x.computo.voci[0].misure[0].h, "2,5+0,2"); // le espressioni non toccate restano
  assert.ok(x.computo.voci[0].misure[0].sal);
  assert.equal(x.computo.voci[2].descrizione, "Punto luce doppio");
  assert.equal(x.computo.voci[3].prezzo, 100);
  assert.equal(x.modifiche.length, 4);
  assert.match(x.modifiche.join("\n"), /voce 1: prezzo 18,35 → 30,00/);
  assert.deepEqual(x.ignorate, []);
  assert.equal(x.originale.voci[0].prezzo, 18.35);
});

test("una riga di misura aggiunta in Excel entra nella voce, le altre restano", async () => {
  const { ws, voce, rileggi } = await apri();
  const r = voce(1);
  ws.insertRow(r + 2, [null, null, "corridoio", 1, 2, null, 2.7, 5.4]);
  const x = await rileggi();
  assert.deepEqual(x.computo.voci[0].misure.map((m) => m.desc), ["bagno", "corridoio", "a dedurre porta"]);
  assert.equal(calcola(x.computo)[0].quantita, 15.06);
  assert.ok(x.computo.voci[0].misure[0].sal);
});

test("quello che non si può riportare viene detto", async () => {
  const { ws, voce, rileggi } = await apri();
  ws.getCell(`I${voce(1) + 3}`).value = "da definire";
  ws.getCell(`H${voce(2) + 2}`).value = 99;
  ws.getCell(`A${voce(3)}`).value = 30;
  const x = await rileggi();
  assert.equal(x.computo.voci[0].prezzo, 18.35);
  assert.match(x.ignorate.join("\n"), /voce 1: il prezzo «da definire»/);
  assert.match(x.ignorate.join("\n"), /voce 2: la quantità totale 99/);
  assert.match(x.ignorate.join("\n"), /voce n\. 30 è stata aggiunta/);
  assert.match(x.ignorate.join("\n"), /voce n\. 3 è stata tolta/);
});

test("una misura non leggibile resta fuori anche dalle formule di Excel", async () => {
  const c = structuredClone(COMPUTO);
  c.voci[0].misure[0].lung = "abc";
  const { ws, voce, rileggi } = await apri(c);
  const r = voce(1) + 1;
  assert.equal(ws.getCell(`E${r}`).value, "abc");
  assert.equal(ws.getCell(`H${r}`).value, null);
  const x = await rileggi();
  assert.deepEqual([x.modifiche, x.ignorate], [[], []]);
});
