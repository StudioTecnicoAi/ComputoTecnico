// Prezzari importati da Excel o CSV: descrizione della voce madre e capitoli (app/src/tabellaPrezzario.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { daTabella } from "../app/src/tabellaPrezzario.js";
import { caricaPrezzario, descrizioneCompleta, cerca, voceDaPrezzario } from "../app/src/prezzariodati.js";

const colonne = { codice: 0, breve: 1, um: 2, prezzo: 3 };
let n = 0;
const prezzario = (righe, col = colonne) => caricaPrezzario("prova" + ++n, async () => JSON.parse(JSON.stringify(daTabella([["Codice", "Descrizione", "U.M.", "Prezzo", "Capitolo"], ...righe], { rigaIntestazione: 0, colonne: col, nome: "Prova" }))));
const voce = (p, cod) => p.vociArr.find((v) => v.codice === cod);

const RIGHE = [
  ["01", "DEMOLIZIONI E RIMOZIONI", "", ""],
  ["01.01", "Demolizione di tramezzi in laterizio", "", ""],
  ["01.01.a", "spessore fino a 12 cm", "mq", "14,50"],
  ["01.01.b", "spessore da 12 a 20 cm", "mq", "19,80"],
  ["01.02.a", "Rimozione di pavimento in ceramica", "mq", "18,35"],
  ["04.01.a", "Pavimento in gres porcellanato", "mq", "46,00"],
];

test("la descrizione della voce madre, senza prezzo, entra in quella delle varianti", async () => {
  const p = await prezzario(RIGHE);
  assert.equal(voceDaPrezzario(p, voce(p, "01.01.a")).descrizione, "Demolizione di tramezzi in laterizio\n– spessore fino a 12 cm");
  assert.equal(p.vociArr.length, 4);
});

test("la ricerca trova le varianti con le parole della voce madre", async () => {
  const p = await prezzario(RIGHE);
  assert.deepEqual(cerca(p, "tramezzi").map((v) => v.codice), ["01.01.a", "01.01.b"]);
});

test("senza la colonna Capitolo le descrizioni non cominciano con «VOCI» né con il titolo del capitolo", async () => {
  const p = await prezzario(RIGHE);
  assert.equal(descrizioneCompleta(p, voce(p, "04.01.a")), "Pavimento in gres porcellanato");
  assert.equal(descrizioneCompleta(p, voce(p, "01.02.a")), "Rimozione di pavimento in ceramica");
});

test("un prezzario importato prima della correzione non mostra più «VOCI» davanti", async () => {
  const p = await caricaPrezzario("vecchio", async () => ({ nodi: [["C001", "VOCI"]], testi: {}, voci: [["04.01.a", "Pavimento in gres", "C001", "mq", 46, "lavorazione", "VOCI", 1, ""]] }));
  assert.equal(descrizioneCompleta(p, p.vociArr[0]), "Pavimento in gres");
});

test("tutte le voci restano raggiungibili dall'elenco dei capitoli", async () => {
  const righeCap = RIGHE.map((r) => [...r, "OPERE"]);
  for (const p of [await prezzario(RIGHE), await prezzario(righeCap, { ...colonne, capitolo: 4 })]) {
    const viste = [];
    const giu = (cod) => (p.figli.get(cod) ?? []).forEach((x) => (x.n ? giu(x.n) : viste.push(p.vociArr[x.v].codice)));
    giu("");
    assert.deepEqual(viste.sort(), p.vociArr.map((v) => v.codice).sort());
  }
});

test("codici senza punti: A01005a prende la descrizione di A01005", async () => {
  const p = await prezzario([["A01005", "Tramezzo in laterizio forato", "", ""], ["A01005a", "spessore 8 cm", "mq", "31,20"]]);
  assert.equal(descrizioneCompleta(p, voce(p, "A01005a")), "Tramezzo in laterizio forato\n– spessore 8 cm");
});

test("una descrizione madre lunga resta intera", async () => {
  const lunga = "Demolizione di tramezzi " + "compreso ogni onere ".repeat(20) + "fine";
  const p = await prezzario([["01.01", lunga, "", ""], ["01.01.a", "fino a 12 cm", "mq", "1,00"]]);
  assert.equal(descrizioneCompleta(p, voce(p, "01.01.a")), lunga + "\n– fino a 12 cm");
});

test("prezzi con le migliaia e senza decimali: «1.250» non diventa 1,25", async () => {
  const p = await prezzario([["1", "Quadro", "cad", "1.250"], ["2", "Punto luce", "cad", "48,75"]]);
  assert.deepEqual(p.vociArr.map((v) => v.prezzo), [1250, 48.75]);
  const q = await prezzario([["1", "Quadro", "cad", "1.250"], ["2", "Punto luce", "cad", "48.75"]]);
  assert.deepEqual(q.vociArr.map((v) => v.prezzo), [1.25, 48.75]);
});
