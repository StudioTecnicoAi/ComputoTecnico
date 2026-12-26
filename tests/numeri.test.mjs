// Misure e prezzi scritti all'italiana (app/src/calc.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as K from "../app/src/calc.js";
import { modello } from "../app/src/esporta/modello.js";
import { strumenti } from "../app/src/strumenti.js";

const computo = (misure, prezzo = 10) => ({ voci: [{ id: "v1", cat: "MURATURE", um: "mq", prezzo, misure }] });
const voce = (misure) => K.calcola(computo(misure))[0];

test("una misura non leggibile non vale 1,00: la riga resta fuori dal totale ed è segnalata", () => {
  const r = voce([{ par: 1, lung: "abc" }, { par: 2, lung: 3 }]);
  assert.equal(r.righe[0].qta, null);
  assert.equal(r.quantita, 6);
  assert.equal(r.errori, 1);
  assert.match(r.righe[0].errori.lung, /«abc»/);
  assert.equal(r.righe[1].errori, undefined);
});

test("anche con «vedi voce» e con la quantità diretta la misura non leggibile non conta", () => {
  const c = computo([{ par: 1, lung: 5 }]);
  c.voci.push({ id: "v2", cat: "MURATURE", um: "mq", prezzo: 1, misure: [{ vedi: "v1", h: "x" }, { qta: "dieci" }] });
  const r = K.calcola(c)[1];
  assert.deepEqual(r.righe.map((f) => f.qta), [null, null]);
  assert.equal(r.errori, 2);
});

test("la stampa scrive accanto alla riga che la misura non è leggibile", () => {
  const M = modello(computo([{ desc: "parete", par: 1, lung: "abc" }]));
  const riga = M.righe.find((x) => x.tipo === "misura");
  assert.ok(riga.errore);
  assert.match(riga.testo, /parete.*misura non leggibile/);
  assert.equal(M.errori.length, 1);
  assert.equal(M.errori[0].n, 1);
});

test("SAL: una misura non leggibile non conta come 1", () => {
  assert.equal(K.qtaSal({ sal: [{ par: 1, lung: "abc" }] }, 0), null);
  assert.equal(K.qtaSal({ sal: [{ par: 2, lung: 3 }] }, 0), 6);
});

test("le misure accettano i numeri con il punto delle migliaia e la virgola", () => {
  for (const [t, n] of [["1.250,50", 1250.5], ["1´250,50", 1250.5], ["1 250,50", 1250.5], ["1.250.000", 1250000], ["4,20", 4.2], ["4.20", 4.2], ["0.125", 0.125], ["-3,5", -3.5], ["1250", 1250], ["2,5+3,40", 5.9], ["1.250,50*2", 2501], ["(1,2+0,8)*3", 6], [".5", 0.5]])
    assert.equal(K.leggiValore(K.testoNumero(t))[0], n, t);
});

test("«1.250» in una misura può essere 1250 o 1,25: si chiede di riscriverlo", () => {
  const v = K.testoNumero("1.250");
  assert.equal(K.valido(v), false);
  assert.match(K.problemaMisura(v), /1250.*1,25/);
  assert.equal(voce([{ par: 1, lung: v }]).righe[0].qta, null);
  // i numeri già salvati e le espressioni restano come prima
  assert.equal(voce([{ par: 1, lung: 1.25 }]).quantita, 1.25);
  assert.equal(K.leggiValore("3.125+2.450")[0], 5.575);
});

test("prezzi: «1.250» è milleduecentocinquanta, «€ 14,50» si legge", () => {
  for (const [t, n] of [["1.250", 1250], ["1.250,00", 1250], ["1250", 1250], ["1.250.000", 1250000], ["€ 14,50", 14.5], ["14,50 €", 14.5], ["14,50 euro", 14.5], ["14.50", 14.5], ["0.125", 0.125], ["3´250,00", 3250], ["1,250.50", 1250.5], ["-12,5", -12.5]])
    assert.equal(K.leggiPrezzo(t), n, t);
  assert.equal(K.leggiPrezzo("  "), undefined);
  for (const t of ["abc", "14,50x", "1,2,3", "€"]) assert.ok(Number.isNaN(K.leggiPrezzo(t)), t);
});

test("l'assistente scrive i decimali col punto: 1.250 resta 1,25 e sa se una misura non si legge", () => {
  let c = computo([]);
  const st = strumenti(() => c, (x) => { c = x; }, () => {}, null, []);
  const agg = st.find((x) => x.name === "aggiungi_misure");
  agg.execute({ id: "v1", righe: [{ lung: "1.250" }] });
  assert.equal(K.calcola(c)[0].quantita, 1.25);
  assert.match(agg.execute({ id: "v1", righe: [{ lung: "abc" }] }), /«abc»/);
});
