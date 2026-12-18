// Campi lunghi nelle entità Base44 (app/src/recordGrandi.js): Base44 rifiuta i campi di testo oltre ~20.000 caratteri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { avvolgi, SOGLIA } from "../app/src/recordGrandi.js";

// entità finta che, come Base44, rifiuta i campi di testo più lunghi di 20.000 caratteri
function entita() {
  const righe = new Map();
  let n = 0;
  const controlla = (d) => {
    for (const [k, v] of Object.entries(d)) if (typeof v === "string" && v.length > 20000) throw new Error(`Field '${k}' exceeds the maximum allowed size.`);
  };
  const filtra = (q) => [...righe.values()].filter((r) => Object.entries(q).every(([k, v]) => r[k] === v));
  return {
    righe,
    list: async () => [...righe.values()],
    filter: async (q) => filtra(q),
    get: async (id) => { if (!righe.has(id)) throw Object.assign(new Error("no"), { status: 404 }); return { ...righe.get(id) }; },
    create: async (d) => { controlla(d); const r = { ...d, id: String(++n) }; righe.set(r.id, r); return { ...r }; },
    bulkCreate: async (ds) => Promise.all(ds.map(async (d) => { controlla(d); const r = { ...d, id: String(++n) }; righe.set(r.id, r); return r; })),
    update: async (id, d) => { controlla(d); const r = { ...righe.get(id), ...d }; righe.set(id, r); return { ...r }; },
    delete: async (id) => { righe.delete(id); return {}; },
    deleteMany: async (q) => { for (const r of filtra(q)) righe.delete(r.id); return {}; },
  };
}

// testo poco comprimibile (numeri pseudo-casuali), come un computo con tante misure diverse
function testo(n) {
  let s = "", x = 7;
  while (s.length < n) { x = (x * 48271) % 2147483647; s += x.toString(36); }
  return s.slice(0, n);
}

test("i testi corti restano come sono", async () => {
  const E = entita(), P = entita();
  const C = avvolgi(E, P);
  const r = await C.create({ json: '{"voci":[]}', nome: "Prova" });
  assert.equal(E.righe.get(r.id).json, '{"voci":[]}');
  assert.equal((await C.get(r.id)).json, '{"voci":[]}');
});

test("un testo lungo ma comprimibile si salva compresso nel record", async () => {
  const E = entita(), P = entita();
  const C = avvolgi(E, P);
  const json = JSON.stringify({ voci: Array.from({ length: 2000 }, (_, i) => ({ codice: "A." + i, descrizione: "Muratura in blocchi di laterizio" })) });
  assert.ok(json.length > 50000);
  const r = await C.create({ json });
  assert.ok(E.righe.get(r.id).json.startsWith("@gz:"));
  assert.equal(P.righe.size, 0);
  assert.equal(r.json, json);
  assert.equal((await C.list())[0].json, json);
});

test("un testo molto lungo va a pezzi, si rilegge intero e le parti vecchie si cancellano", async () => {
  const E = entita(), P = entita();
  const C = avvolgi(E, P);
  const json = testo(200000);
  const r = await C.create({ json });
  assert.match(E.righe.get(r.id).json, /^@parti:[0-9a-f]+:\d+$/);
  assert.ok(P.righe.size > 1);
  for (const p of P.righe.values()) assert.ok(p.s.length <= SOGLIA);
  assert.equal((await C.get(r.id)).json, json);
  assert.equal((await C.filter({}))[0].json, json);

  const nuovo = testo(120000) + "fine";
  await C.update(r.id, { json: nuovo });
  assert.equal((await C.get(r.id)).json, nuovo);
  const chiave = E.righe.get(r.id).json.split(":")[1];
  assert.ok([...P.righe.values()].every((p) => p.chiave === chiave), "restano solo le parti del salvataggio nuovo");

  await C.update(r.id, { modalita: "completa" });
  assert.equal((await C.get(r.id)).json, nuovo, "un cambio di altri campi non tocca le parti");

  await C.delete(r.id);
  assert.equal(P.righe.size, 0);
});

test("gli aggiornamenti in tempo reale arrivano con il testo intero", async () => {
  const E = entita(), P = entita();
  let cb;
  E.subscribe = (f) => { cb = f; return () => {}; };
  const C = avvolgi(E, P);
  const json = testo(60000);
  const r = await C.create({ json });
  const ricevuti = [];
  C.subscribe((ev) => ricevuti.push(ev));
  await cb({ type: "update", id: r.id, data: E.righe.get(r.id) });
  assert.equal(ricevuti[0].data.json, json);
});
