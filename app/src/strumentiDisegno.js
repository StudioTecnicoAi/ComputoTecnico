// Strumenti per l'AI collegata (programma desktop) che lavorano sui disegni DWG/DXF aperti nel computo.
// Le righe create sono «collegate» come quelle inserite a mano dal pannello Disegno: quando l'utente
// sostituisce il disegno con una versione modificata si ricalcolano da sole (vedi ricalcola in app.jsx).
import * as K from "./calc.js";
import { applicaRegola, fattoreIniziale } from "./misureDisegno.js";

const TIPI = { LINE: "linea", LWPOLYLINE: "polilinea", POLYLINE2D: "polilinea", POLYLINE3D: "polilinea 3D", CIRCLE: "cerchio", ARC: "arco", ELLIPSE: "ellisse", SPLINE: "spline", HATCH: "retino", SOLID: "solido", INSERT: "blocco", TEXT: "testo", MTEXT: "testo", DIMENSION: "quota", "3DFACE": "faccia 3D", LEADER: "direttrice" };
const R2 = (v) => Math.round(v * 100) / 100;
const R3 = (v) => Math.round(v * 1000) / 1000;
const GRANDEZZA = { area: "area", lunghezza: "len", numero: "n" };
const DIM = { area: 2, len: 1, n: 0 };

// punto dentro un poligono; v = vertici piatti [x0,y0,x1,y1,…] come nel modello del disegno
function dentro(x, y, v) {
  let ok = false;
  const n = v.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = v[2 * i], yi = v[2 * i + 1], xj = v[2 * j], yj = v[2 * j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
}
const SOLO_MISURA = /^(s\.?u\.?|sup\.?|h|hm|h\.?)?\s*[=:]?\s*\d+([.,]\d+)?\s*(mq|m2|m²|m|cm|ml)?$/i;
const testiDi = (m) => {
  const out = [];
  for (const e of m.ents) for (const t of e.tx ?? []) if (String(t.s ?? "").trim()) out.push({ s: String(t.s).replace(/\s+/g, " ").trim(), x: t.x, y: t.y, l: e.l });
  return out;
};
// i testi scritti dentro una figura chiusa (es. il nome del locale dentro il suo perimetro)
function etichette(m, ents) {
  const chiusi = ents.filter((e) => e.area != null && e.p?.some((p) => p.z && p.v?.length >= 6));
  if (!chiusi.length || chiusi.length > 3000) return new Map();
  const testi = testiDi(m);
  const out = new Map();
  for (const e of chiusi) {
    const ps = e.p.filter((p) => p.z && p.v.length >= 6);
    // scarto le scritte che sono solo misure (es. «31.20 mq», «h 2,70»): cambierebbero con il disegno
    const dentroE = testi.filter((t) => !SOLO_MISURA.test(t.s) && ps.some((p) => dentro(t.x, t.y, p.v))).map((t) => t.s);
    if (dentroE.length) out.set(e.h, dentroE.slice(0, 3).join(" · ").slice(0, 120));
  }
  return out;
}

/**
 * getC/setC: computo aperto; getModelli: () => { [idDisegno]: modello letto dal DWG }; avviso: messaggio nel programma.
 */
/**
 * apri (solo programma desktop): async (percorso, sostituisci) → { id } del disegno aperto, oppure
 * { cartella, disegni:[percorsi] } se il percorso è una cartella.
 */
export function strumentiDisegno({ getC, setC, getModelli, avviso, online = false, apri = null }) {
  const APRI = online
    ? "chiedi all'utente di aprire il DWG o DXF nel pannello Disegno di ComputoTecnico online (app.studiotecnico.ai): viene salvato nell'account e poi lo puoi leggere"
    : apri
      ? "aprilo con apri_disegno indicando il percorso del file .dwg/.dxf sul computer (se non lo conosci chiedilo all'utente, o elenca una cartella), oppure chiedi all'utente di aprirlo nel pannello Disegno"
      : "chiedi all'utente di aprire il DWG o DXF nel pannello Disegno di ComputoTecnico";
  const disegno = (id) => {
    const c = getC();
    if (!c) throw new Error("in ComputoTecnico non c'è nessun computo aperto");
    const ds = c.disegni ?? [];
    if (!ds.length) throw new Error("il computo non ha disegni: " + APRI);
    const d = id ? ds.find((x) => x.id === id || x.nome === id) : ds[0];
    if (!d) throw new Error("disegno «" + id + "» inesistente; disegni del computo: " + ds.map((x) => x.id + " (" + x.nome + ")").join(", "));
    const m = getModelli()[d.id];
    if (!m) throw new Error("il disegno " + d.nome + " non è disponibile: " + (online ? "è stato aperto prima che i disegni si salvassero nell'account, oppure con il programma desktop; " + APRI.replace("il DWG o DXF", "di nuovo il DWG") : "chiedi all'utente di aprirlo nel pannello Disegno (o di riaprirlo se è stato spostato)"));
    const f = d.f ?? fattoreIniziale(m);
    return { c, d, m, f };
  };
  const nomeLayer = (m, e) => m.layers[e.l]?.n ?? "0";
  const filtra = (m, { layer, blocco, tipi, elementi }) => {
    let es = m.ents;
    if (elementi?.length) { const s = new Set(elementi.map(String)); es = es.filter((e) => s.has(String(e.h))); }
    if (layer?.length) { const s = new Set(layer.map((x) => String(x).toUpperCase())); es = es.filter((e) => s.has(nomeLayer(m, e).toUpperCase())); }
    if (blocco) es = es.filter((e) => e.blk && e.blk.toUpperCase() === String(blocco).toUpperCase());
    if (tipi?.length) { const s = new Set(tipi.map((x) => String(x).toUpperCase())); es = es.filter((e) => s.has(e.t)); }
    return es;
  };
  const SCHEMA_FILTRO = {
    disegno: { type: "string", description: "id del disegno (da leggi_disegno); se manca il primo del computo" },
    layer: { type: "array", items: { type: "string" }, description: "nomi dei layer" },
    blocco: { type: "string", description: "nome del blocco (per contare simboli: prese, sanitari, porte…)" },
    tipi: { type: "array", items: { type: "string" }, description: "tipi di entità DXF: LWPOLYLINE, LINE, ARC, CIRCLE, HATCH, INSERT…" },
  };

  const strumentoApri = apri && {
    name: "apri_disegno",
    description: "Apre nel computo un file DWG o DXF che si trova sul computer dell'utente, dal percorso completo (es. C:\\Progetti\\Rossi\\pianta.dwg), come se l'utente lo caricasse nel pannello Disegno. Se il percorso è una cartella elenca i DWG/DXF che contiene. Con «sostituisci» (id di un disegno già nel computo) carica la nuova versione al suo posto e ricalcola le righe collegate. I file allegati alla chat non sono raggiungibili: serve il percorso sul disco.",
    inputSchema: { type: "object", properties: { percorso: { type: "string", description: "percorso completo del file .dwg/.dxf o di una cartella" }, sostituisci: { type: "string", description: "id del disegno da aggiornare con questa versione (da leggi_disegno)" } }, required: ["percorso"] },
    execute: async ({ percorso, sostituisci }) => {
      if (!getC()) throw new Error("in ComputoTecnico non c'è nessun computo aperto: chiedi all'utente di aprirne o crearne uno");
      if (sostituisci && !(getC().disegni ?? []).some((d) => d.id === sostituisci)) throw new Error("disegno " + sostituisci + " inesistente");
      avviso("apro il disegno " + String(percorso).split(/[\\/]/).pop() + "…");
      const r = await apri(String(percorso), sostituisci || undefined);
      if (r.cartella) return JSON.stringify({ cartella: r.cartella, disegni: r.disegni, nota: r.disegni.length ? "scegli il file e richiama apri_disegno con il suo percorso" : "nella cartella non ci sono file .dwg o .dxf" });
      // il modello arriva al programma con il prossimo aggiornamento dello schermo
      for (let i = 0; i < 40 && !getModelli()[r.id]; i++) await new Promise((ok) => setTimeout(ok, 50));
      const m = getModelli()[r.id];
      return JSON.stringify({ disegno: r.id, aperto: true, elementi: m?.ents.length, layer: m?.layers.filter((l) => l.usato).length, ...(sostituisci ? { nota: "righe collegate ricalcolate sulla nuova versione" } : { nota: "ora usa leggi_disegno" }) });
    },
  };
  return [
    ...(strumentoApri ? [strumentoApri] : []),
    {
      name: "leggi_disegno",
      description: "Legge il disegno DWG/DXF aperto nel computo: elenco dei disegni, scala (metri per unità), e per ogni layer numero di elementi, tipi, aree delle figure chiuse e lunghezze in m²/m; blocchi con i conteggi; i testi del disegno (es. nomi dei locali). Chiamalo prima di misurare. Se il computo non ha disegni, chiedi all'utente di aprire il DWG nel pannello Disegno.",
      inputSchema: { type: "object", properties: { disegno: SCHEMA_FILTRO.disegno } },
      execute: ({ disegno: id }) => {
        const { c, d, m, f } = disegno(id);
        const layer = new Map();
        const blocchi = new Map();
        for (const e of m.ents) {
          const n = nomeLayer(m, e);
          const L = layer.get(n) ?? { nome: n, elementi: 0, tipi: {}, figure_chiuse: 0, area_m2: 0, lunghezza_m: 0 };
          L.elementi++;
          L.tipi[e.t] = (L.tipi[e.t] ?? 0) + 1;
          if (e.area != null) { L.figure_chiuse++; L.area_m2 += e.area * f * f; }
          if (e.len) L.lunghezza_m += e.len * f;
          layer.set(n, L);
          if (e.blk) { const b = blocchi.get(e.blk) ?? { nome: e.blk, numero: 0, layer: new Set() }; b.numero++; b.layer.add(n); blocchi.set(e.blk, b); }
        }
        const testi = testiDi(m);
        return JSON.stringify({
          disegni: (c.disegni ?? []).map((x) => ({ id: x.id, nome: x.nome, caricato: !!getModelli()[x.id] })),
          disegno: d.id, nome: d.nome, metri_per_unita: f,
          layer: [...layer.values()].filter((L) => L.elementi).map((L) => ({ ...L, area_m2: R2(L.area_m2), lunghezza_m: R2(L.lunghezza_m) })).sort((a, b) => b.elementi - a.elementi),
          blocchi: [...blocchi.values()].map((b) => ({ nome: b.nome, numero: b.numero, layer: [...b.layer] })).sort((a, b) => b.numero - a.numero),
          testi: testi.slice(0, 200).map((t) => ({ testo: t.s, layer: m.layers[t.l]?.n })),
          testi_totali: testi.length,
          nota: "Le aree sono delle figure chiuse (polilinee chiuse, cerchi, retini). Con misura_disegno ottieni i singoli elementi con id e il testo scritto dentro ciascuna figura (di solito il nome del locale).",
        });
      },
    },
    {
      name: "misura_disegno",
      description: "Elenca gli elementi del disegno scelti per layer, blocco o tipo, con id, lunghezza (m), area (m²) e il testo scritto dentro la figura (es. il nome del locale). Usalo per decidere cosa inserire nel computo; gli id servono ad aggiungi_misure_da_disegno.",
      inputSchema: { type: "object", properties: { ...SCHEMA_FILTRO, solo_chiusi: { type: "boolean", description: "solo figure chiuse con area (es. per i pavimenti)" } } },
      execute: ({ disegno: id, layer, blocco, tipi, solo_chiusi }) => {
        const { d, m, f } = disegno(id);
        let es = filtra(m, { layer, blocco, tipi }).filter((e) => !TIPI[e.t] || !["testo", "quota"].includes(TIPI[e.t]));
        if (solo_chiusi) es = es.filter((e) => e.area != null);
        const et = etichette(m, es);
        const tot = es.reduce((a, e) => ({ l: a.l + (e.len ?? 0), a: a.a + (e.area ?? 0) }), { l: 0, a: 0 });
        return JSON.stringify({
          disegno: d.id, elementi_trovati: es.length,
          totale: { numero: es.length, lunghezza_m: R2(tot.l * f), area_m2: R2(tot.a * f * f) },
          elementi: es.slice(0, 400).map((e) => ({
            id: e.h, tipo: e.t, layer: nomeLayer(m, e), ...(e.blk ? { blocco: e.blk } : {}),
            ...(e.len ? { lunghezza_m: R2(e.len * f) } : {}), ...(e.area != null ? { area_m2: R2(e.area * f * f) } : {}),
            ...(et.get(e.h) ? { testo_dentro: et.get(e.h) } : {}),
          })),
          ...(es.length > 400 ? { nota: "mostrati i primi 400: restringi il filtro" } : {}),
        });
      },
    },
    {
      name: "aggiungi_misure_da_disegno",
      description: "Aggiunge a una voce righe di misura prese dal disegno e COLLEGATE agli elementi: se l'utente sostituisce il DWG con una versione modificata (es. vertici spostati, elementi aggiunti) le quantità si ricalcolano da sole. Indica gli elementi con «elementi» (id da misura_disegno) oppure con layer/blocco/tipi: in quel caso, senza una_riga_per_elemento, la riga segue la regola e conta anche gli elementi aggiunti in futuro su quel layer o blocco. grandezza: area (m²), lunghezza (m), numero (pezzi). Per le pareti: lunghezza con altre_misure.h = altezza.",
      inputSchema: {
        type: "object",
        properties: {
          voce: { type: "string", description: "id della voce (da leggi_computo)" },
          grandezza: { type: "string", enum: ["area", "lunghezza", "numero"] },
          elementi: { type: "array", items: { type: "string" }, description: "id degli elementi del disegno" },
          ...SCHEMA_FILTRO,
          una_riga_per_elemento: { type: "boolean", description: "una riga per ciascun elemento, descritta con il testo dentro la figura (es. nome del locale)" },
          descrizione: { type: "string", description: "descrizione della riga (se una sola)" },
          altre_misure: { type: "object", properties: { par: { type: "number" }, lung: { type: "number" }, larg: { type: "number" }, h: { type: "number" } }, description: "altri fattori della riga, es. h = altezza per passare da lunghezza a superficie di parete" },
        },
        required: ["voce", "grandezza"],
      },
      execute: ({ voce, grandezza, elementi, disegno: id, layer, blocco, tipi, una_riga_per_elemento, descrizione, altre_misure }) => {
        const { c, d, m, f } = disegno(id);
        const i = c.voci.findIndex((v) => v.id === String(voce));
        if (i < 0) throw new Error("voce " + voce + " inesistente: usa gli id di leggi_computo");
        const k = GRANDEZZA[grandezza];
        if (!k) throw new Error("grandezza deve essere area, lunghezza o numero");
        if (!elementi?.length && !layer?.length && !blocco) throw new Error("indica gli elementi (id) oppure un layer o un blocco");
        let es = filtra(m, { elementi, layer, blocco, tipi }).filter((e) => (k === "len" ? e.len > 0 : k === "area" ? e.area != null : true));
        if (!es.length) throw new Error("nessun elemento del disegno corrisponde (per l'area servono figure chiuse): controlla con misura_disegno");
        const col = k === "n" ? "par" : "lung";
        const base = {};
        for (const kk of ["par", "lung", "larg", "h"]) if (altre_misure?.[kk] != null && kk !== col) base[kk] = Number(altre_misure[kk]);
        if (col !== "par" && base.par === undefined) base.par = 1;
        const conv = (raw) => (DIM[k] ? R3(raw * Math.pow(f, DIM[k])) : raw);
        const valore = (e) => (k === "len" ? e.len : k === "area" ? e.area : 1);
        const riga = (desc, raw, dwg) => ({ desc, ...base, [col]: conv(raw), dwg: { d: d.id, k, c: col, ...dwg } });
        let righe;
        if (una_riga_per_elemento) {
          const et = etichette(m, es);
          righe = es.map((e, n) => riga(et.get(e.h) || (descrizione || (k === "n" ? "Elemento" : TIPI[e.t] || e.t)) + " " + (n + 1), valore(e), { h: [e.h] }));
        } else {
          // con layer o blocco e senza elenco di id: la riga segue la regola (include anche elementi aggiunti in futuro)
          const regola = elementi?.length ? null : blocco ? { tipo: "blocco", nome: es[0].blk, ...(layer?.length === 1 ? { layer: nomeLayer(m, es[0]) } : {}) } : { tipo: "layer", layers: [...new Set(es.map((e) => nomeLayer(m, e)))], ...(tipi?.length ? { tipi: tipi.map((t) => String(t).toUpperCase()) } : {}) };
          const hs = regola ? applicaRegola(m, regola) : es.map((e) => e.h);
          const idx = new Map(m.ents.map((e) => [e.h, e]));
          const raw = hs.reduce((a, h) => { const e = idx.get(h); return a + (e ? (k === "len" ? e.len ?? 0 : k === "area" ? e.area ?? 0 : 1) : 0); }, 0);
          const desc = descrizione || (blocco ? "Blocco " + es[0].blk : (layer?.length ? layer.join(", ") : "Elementi") + " · " + hs.length + (hs.length === 1 ? " elemento" : " elementi")) + " su " + d.nome;
          righe = [riga(desc, raw, { h: hs, ...(regola ? { regola } : {}) })];
        }
        avviso("Misuro sul disegno " + d.nome + " per la voce " + (K.calcola(c).find((r) => r.v.id === voce)?.n ?? "") + "…");
        const y = K.aggiungiMisure(c, i, righe);
        setC(y);
        const r = K.calcola(y).find((x) => x.v.id === voce);
        return JSON.stringify({ righe_aggiunte: righe.length, valori: righe.slice(0, 50).map((x) => ({ desc: x.desc, [col]: x[col] })), quantita_voce: r?.quantita, nota: "righe collegate al disegno: si aggiornano quando l'utente sostituisce il DWG" });
      },
    },
  ];
}
