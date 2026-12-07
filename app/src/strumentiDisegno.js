// Strumenti per l'AI collegata (programma desktop) che lavorano sui disegni DWG/DXF aperti nel computo.
// Le righe create sono «collegate» come quelle inserite a mano dal pannello Disegno: quando l'utente
// sostituisce il disegno con una versione modificata si ricalcolano da sole (vedi ricalcola in app.jsx).
import * as K from "./calc.js";
import { applicaRegola, fattoreIniziale, controllaScala, entiDellaNota, figuraSotto, bbEnt, angoliRiquadro, areaPunti, lunghezzaPunti } from "./misureDisegno.js";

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

// descrizione di una nota per l'AI, con le misure in metri
function analizza(m, f, n) {
  const nome = (e) => m.layers[e.l]?.n ?? "0";
  const info = (e, et) => ({ id: e.h, tipo: e.t, layer: nome(e), ...(e.blk ? { blocco: e.blk } : {}), ...(e.len ? { lunghezza_m: R2(e.len * f) } : {}), ...(e.area != null ? { area_m2: R2(e.area * f * f) } : {}), ...(et?.get(e.h) ? { testo_dentro: et.get(e.h) } : {}) });
  const o = { numero: n.num, testo: n.testo, stato: n.stato ?? "aperta", ...(n.esito ? { esito: n.esito } : {}) };
  const es = entiDellaNota(m, n);
  const testiIn = (lista) => [...new Set(lista.flatMap((e) => (e.tx ?? []).map((t) => String(t.s ?? "").replace(/\s+/g, " ").trim())).filter(Boolean))];
  if (n.riquadro) {
    const r = n.riquadro;
    const lay = new Map();
    const blocchi = new Map();
    for (const e of es) {
      const L = lay.get(nome(e)) ?? { layer: nome(e), elementi: 0, tipi: {}, lunghezza_m: 0 };
      L.elementi++; L.tipi[e.t] = (L.tipi[e.t] ?? 0) + 1; L.lunghezza_m += (e.len ?? 0) * f;
      lay.set(nome(e), L);
      if (e.blk) { const b = blocchi.get(e.blk) ?? { blocco: e.blk, numero: 0, larghezza_m: 0, altezza_m: 0 }; b.numero++; const bb = bbEnt(e); if (bb) { b.larghezza_m = R2((bb[2] - bb[0]) * f); b.altezza_m = R2((bb[3] - bb[1]) * f); } blocchi.set(e.blk, b); }
    }
    const chiuse = es.filter((e) => e.area != null && e.area > 0).sort((a, b) => b.area - a.area);
    const et = etichette(m, chiuse.slice(0, 200));
    // figure chiuse ripetute con le stesse misure (es. pannelli fotovoltaici, lucernari, posti auto disegnati
    // come rettangoli e non come blocchi): servono per contare gli elementi
    const gruppi = new Map();
    for (const e of chiuse) {
      const bb = bbEnt(e);
      if (!bb) continue;
      const a = R2((bb[2] - bb[0]) * f), b = R2((bb[3] - bb[1]) * f);
      const k = Math.min(a, b) + "x" + Math.max(a, b) + "|" + nome(e);
      const g = gruppi.get(k) ?? { numero: 0, larghezza_m: Math.min(a, b), lunghezza_m: Math.max(a, b), area_m2: R2(e.area * f * f), layer: nome(e), id: [] };
      g.numero++; if (g.id.length < 100) g.id.push(e.h);
      gruppi.set(k, g);
    }
    Object.assign(o, {
      tipo: "riquadro",
      riquadro: { larghezza_m: R2((r[2] - r[0]) * f), altezza_m: R2((r[3] - r[1]) * f), area_m2: R2((r[2] - r[0]) * (r[3] - r[1]) * f * f) },
      elementi_dentro: es.length,
      layer: [...lay.values()].sort((a, b) => b.elementi - a.elementi).slice(0, 20).map((L) => ({ ...L, lunghezza_m: R2(L.lunghezza_m) })),
      figure_chiuse: chiuse.slice(0, 60).map((e) => { const bb = bbEnt(e); return { ...info(e, et), larghezza_m: R2((bb[2] - bb[0]) * f), altezza_m: R2((bb[3] - bb[1]) * f) }; }),
      ...(chiuse.length > 60 ? { figure_chiuse_totali: chiuse.length } : {}),
      ...([...gruppi.values()].some((g) => g.numero > 1) ? { figure_uguali: [...gruppi.values()].filter((g) => g.numero > 1).sort((a, b) => b.numero - a.numero).slice(0, 15) } : {}),
      blocchi: [...blocchi.values()].sort((a, b) => b.numero - a.numero),
      quote_m: es.filter((e) => e.mis != null).slice(0, 40).map((e) => R2(e.mis * f)),
      testi: testiIn(es).slice(0, 60),
    });
  } else {
    const fig = figuraSotto(m, n.x, n.y);
    const diag = Math.hypot(m.ext[2] - m.ext[0], m.ext[3] - m.ext[1]);
    const vicini = testiDi(m).map((t) => ({ ...t, d: Math.hypot(t.x - n.x, t.y - n.y) })).filter((t) => t.d < diag * 0.03).sort((a, b) => a.d - b.d).slice(0, 8);
    Object.assign(o, {
      tipo: "punto",
      elementi: es.slice(0, 50).map((e) => info(e)),
      ...(n.h?.length && es.length < n.h.length ? { elementi_non_piu_presenti: n.h.length - es.length } : {}),
      ...(fig ? { dentro_la_figura: info(fig, etichette(m, [fig])) } : {}),
      testi_vicini: vicini.map((t) => ({ testo: t.s, distanza_m: R2(t.d * f) })),
    });
  }
  return o;
}

// la scala in uso non torna con le quote/superfici scritte nel disegno: l'AI non deve misurare finché l'utente non la corregge
function avvisoScala(m, f, d) {
  if (d?.scalaDaConfermare) return { scala_da_confermare: "L'utente non ha ancora confermato in che unità è disegnato il file (riquadro «Scala del disegno» nel pannello Disegno, ora impostato " + f + " m per unità). Prima di misurare chiedigli di confermarla, poi rileggi." };
  const s = controllaScala(m, f);
  if (!s) return {};
  return { scala_sospetta: { ...s, cosa_fare: "La scala del disegno sembra sbagliata (" + s.indizi + " dicono che è in " + s.unita_suggerita + ", ma è impostato " + f + " m per unità): tutte le misure in metri qui sono sbagliate di un fattore " + R3(s.metri_per_unita_suggeriti / f) + ". Non misurare e non inserire niente: chiedi all'utente di cliccare «usa " + s.unita_suggerita + "» in basso nel pannello Disegno (oppure scegliere «" + s.unita_suggerita + "» in Unità disegno), poi rileggi." } };
}

/**
 * getC/setC: computo aperto; getModelli: () => { [idDisegno]: modello letto dal DWG }; avviso: messaggio nel programma.
 */
/**
 * apri (solo programma desktop): async (percorso, sostituisci) → { id } del disegno aperto, oppure
 * { cartella, disegni:[percorsi] } se il percorso è una cartella.
 */
/**
 * immagine (solo programma desktop): (m, f, nota) → PNG in base64 della zona della nota, o null.
 * Con immagine, leggi_note_disegno restituisce { testo, immagini } invece del solo testo.
 */
export function strumentiDisegno({ getC, setC, getModelli, avviso, online = false, apri = null, immagine = null }) {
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
  const notaDi = (d, num) => {
    const n = (d.note ?? []).find((x) => String(x.num) === String(num));
    if (!n) throw new Error("nota " + num + " inesistente sul disegno " + d.nome + (d.note?.length ? "; note: " + d.note.map((x) => x.num).join(", ") : ": non ha note"));
    return n;
  };
  const filtra = (m, { layer, blocco, tipi, elementi, nota }, d) => {
    let es = m.ents;
    if (nota != null) { const s = new Set(entiDellaNota(m, notaDi(d, nota)).map((e) => e.h)); es = es.filter((e) => s.has(e.h)); }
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
    nota: { type: "number", description: "numero di una nota dell'utente sul disegno (da leggi_note_disegno): limita agli elementi della nota (dentro il suo riquadro, o quelli indicati)" },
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
          ...avvisoScala(m, f, d),
          layer: [...layer.values()].filter((L) => L.elementi).map((L) => ({ ...L, area_m2: R2(L.area_m2), lunghezza_m: R2(L.lunghezza_m) })).sort((a, b) => b.elementi - a.elementi),
          blocchi: [...blocchi.values()].map((b) => ({ nome: b.nome, numero: b.numero, layer: [...b.layer] })).sort((a, b) => b.numero - a.numero),
          testi: testi.slice(0, 200).map((t) => ({ testo: t.s, layer: m.layers[t.l]?.n })),
          testi_totali: testi.length,
          ...((d.note ?? []).some((n) => n.stato !== "fatta") ? { note_aperte: (d.note ?? []).filter((n) => n.stato !== "fatta").length, note: "l'utente ha lasciato note sul disegno: leggile con leggi_note_disegno" } : {}),
          nota: "Le aree sono delle figure chiuse (polilinee chiuse, cerchi, retini). Con misura_disegno ottieni i singoli elementi con id e il testo scritto dentro ciascuna figura (di solito il nome del locale).",
        });
      },
    },
    {
      name: "misura_disegno",
      description: "Elenca gli elementi del disegno scelti per layer, blocco o tipo, con id, lunghezza (m), area (m²) e il testo scritto dentro la figura (es. il nome del locale). Usalo per decidere cosa inserire nel computo; gli id servono ad aggiungi_misure_da_disegno.",
      inputSchema: { type: "object", properties: { ...SCHEMA_FILTRO, solo_chiusi: { type: "boolean", description: "solo figure chiuse con area (es. per i pavimenti)" } } },
      execute: ({ disegno: id, layer, blocco, tipi, solo_chiusi, nota }) => {
        const { d, m, f } = disegno(id);
        let es = filtra(m, { layer, blocco, tipi, nota }, d).filter((e) => !TIPI[e.t] || !["testo", "quota"].includes(TIPI[e.t]));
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
          altre_misure: { type: "object", properties: { par: { type: "number" }, lung: { type: "number" }, larg: { type: "number" }, h: { type: "number" } }, description: "altri fattori della riga, es. h = altezza per passare da lunghezza a superficie di parete; par = -1 per una riga a dedurre (es. aperture)" },
          riquadro_nota: { type: "boolean", description: "con «nota» (di tipo riquadro) e senza elementi/layer/blocco: misura il riquadro stesso (area = base × altezza, lunghezza = base), es. la facciata; collegata al disegno" },
        },
        required: ["voce", "grandezza"],
      },
      execute: ({ voce, grandezza, elementi, disegno: id, layer, blocco, tipi, nota, riquadro_nota, una_riga_per_elemento, descrizione, altre_misure }) => {
        const { c, d, m, f } = disegno(id);
        const i = c.voci.findIndex((v) => v.id === String(voce));
        if (i < 0) throw new Error("voce " + voce + " inesistente: usa gli id di leggi_computo");
        const k = GRANDEZZA[grandezza];
        if (!k) throw new Error("grandezza deve essere area, lunghezza o numero");
        const base0 = {};
        for (const kk of ["par", "lung", "larg", "h"]) if (altre_misure?.[kk] != null) base0[kk] = Number(altre_misure[kk]);
        if (riquadro_nota) {
          const n = notaDi(d, nota);
          if (!n.riquadro) throw new Error("la nota " + n.num + " è un punto, non un riquadro");
          if (k === "n") throw new Error("con riquadro_nota usa area o lunghezza");
          const pt = k === "area" ? angoliRiquadro(n.riquadro) : angoliRiquadro(n.riquadro).slice(0, 2);
          const raw = k === "area" ? areaPunti(pt) : lunghezzaPunti(pt);
          const col = "lung";
          const base = { ...base0 }; delete base[col];
          if (base.par === undefined) base.par = 1;
          const riga = { desc: descrizione || "Nota " + n.num + " su " + d.nome, ...base, [col]: R3(raw * Math.pow(f, DIM[k])), dwg: { d: d.id, k, c: col, pt } };
          const y = K.aggiungiMisure(c, i, [riga]);
          setC(y);
          const r = K.calcola(y).find((x) => x.v.id === voce);
          return JSON.stringify({ righe_aggiunte: 1, valori: [{ desc: riga.desc, [col]: riga[col], ...base }], quantita_voce: r?.quantita, nota: "riga collegata al riquadro della nota" });
        }
        if (!elementi?.length && !layer?.length && !blocco && nota == null) throw new Error("indica gli elementi (id) oppure un layer, un blocco o una nota");
        let es = filtra(m, { elementi, layer, blocco, tipi, nota }, d).filter((e) => (k === "len" ? e.len > 0 : k === "area" ? e.area != null : true));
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
          const regola = elementi?.length || nota != null ? null : blocco ? { tipo: "blocco", nome: es[0].blk, ...(layer?.length === 1 ? { layer: nomeLayer(m, es[0]) } : {}) } : { tipo: "layer", layers: [...new Set(es.map((e) => nomeLayer(m, e)))], ...(tipi?.length ? { tipi: tipi.map((t) => String(t).toUpperCase()) } : {}) };
          const hs = regola ? applicaRegola(m, regola) : es.map((e) => e.h);
          const idx = new Map(m.ents.map((e) => [e.h, e]));
          const raw = hs.reduce((a, h) => { const e = idx.get(h); return a + (e ? (k === "len" ? e.len ?? 0 : k === "area" ? e.area ?? 0 : 1) : 0); }, 0);
          const desc = descrizione || (nota != null && !blocco && !layer?.length ? "Nota " + nota : blocco ? "Blocco " + es[0].blk : (layer?.length ? layer.join(", ") : "Elementi") + " · " + hs.length + (hs.length === 1 ? " elemento" : " elementi")) + " su " + d.nome;
          righe = [riga(desc, raw, { h: hs, ...(regola ? { regola } : {}) })];
        }
        avviso("Misuro sul disegno " + d.nome + " per la voce " + (K.calcola(c).find((r) => r.v.id === voce)?.n ?? "") + "…");
        const y = K.aggiungiMisure(c, i, righe);
        setC(y);
        const r = K.calcola(y).find((x) => x.v.id === voce);
        return JSON.stringify({ righe_aggiunte: righe.length, valori: righe.slice(0, 50).map((x) => ({ desc: x.desc, [col]: x[col] })), quantita_voce: r?.quantita, nota: "righe collegate al disegno: si aggiornano quando l'utente sostituisce il DWG" });
      },
    },
    {
      name: "leggi_note_disegno",
      description: "Legge le note che l'utente ha lasciato sui disegni del computo per indicarti cosa fare (es. un riquadro su una facciata con «cappotto su questa facciata»). Per ogni nota: testo, numero e, per un riquadro, base × altezza in metri, elementi contenuti per layer, figure chiuse con area (es. aperture), figure uguali ripetute contate (es. pannelli fotovoltaici disegnati come rettangoli), blocchi contati, quote e testi; per un punto gli elementi indicati, il locale (figura chiusa) che lo contiene e i testi vicini. Nel programma desktop allega anche un'immagine della zona di ogni nota, per vedere cosa sono gli elementi. Se c'è scala_sospetta fermati e chiedi all'utente di correggere l'unità. Poi esegui quanto chiesto (conta gli elementi da figure_uguali o blocchi e usa le loro misure, es. pannelli × area; cerca le voci nel prezzario con più parole chiave, usa aggiungi_misure_da_disegno con «nota», o con riquadro_nota per misurare il riquadro stesso; aperture a dedurre con altre_misure.par = -1), spiega all'utente cosa hai misurato e segna la nota come fatta con aggiorna_nota_disegno.",
      inputSchema: { type: "object", properties: { disegno: { type: "string", description: "id del disegno; se manca, tutti i disegni del computo" }, anche_fatte: { type: "boolean", description: "includi le note già segnate come fatte" } } },
      execute: async ({ disegno: id, anche_fatte }) => {
        const c = getC();
        if (!c) throw new Error("in ComputoTecnico non c'è nessun computo aperto");
        const ds = id ? [disegno(id).d] : c.disegni ?? [];
        const out = [];
        const immagini = [];
        for (const d of ds) {
          const note = (d.note ?? []).filter((n) => anche_fatte || n.stato !== "fatta");
          if (!note.length) continue;
          const m = getModelli()[d.id];
          if (!m) { out.push({ disegno: d.id, nome: d.nome, note: note.map((n) => ({ numero: n.num, testo: n.testo, stato: n.stato })), avviso: "disegno non caricato: chiedi all'utente di aprirlo nel pannello Disegno per avere le misure" }); continue; }
          const f = d.f ?? fattoreIniziale(m);
          out.push({ disegno: d.id, nome: d.nome, metri_per_unita: f, ...avvisoScala(m, f, d), note: note.map((n) => analizza(m, f, n)) });
          // un'immagine per nota (al massimo 6), nell'ordine delle note
          if (immagine) for (const n of note) {
            if (immagini.length >= 6) break;
            let dati = null;
            try { dati = await immagine(m, f, n); } catch { dati = null; }
            if (dati) { immagini.push({ dati, mime: "image/png" }); out.at(-1).note.find((x) => x.numero === n.num).immagine = "immagine " + immagini.length + " allegata"; }
          }
        }
        if (!out.length) return JSON.stringify({ note: [], nota: "nessuna nota " + (anche_fatte ? "" : "aperta ") + "sui disegni del computo: l'utente le aggiunge con lo strumento Nota del pannello Disegno" });
        const testo = JSON.stringify({ disegni: out, ...(immagini.length ? { immagini: "Allegate le immagini delle zone delle note: il riquadro rosso tratteggiato è la zona indicata dall'utente, attorno c'è un po' di contesto; per una nota a punto il segnaposto rosso numerato. In basso a sinistra la barra di scala. Usale per capire cosa sono gli elementi (pannelli, finestre, porte, copertura…), ma prendi numeri e misure dai dati, non dall'immagine." } : {}) });
        return immagini.length ? { testo, immagini } : testo;
      },
    },
    {
      name: "aggiorna_nota_disegno",
      description: "Segna una nota dell'utente sul disegno come fatta (con l'esito: cosa hai aggiunto, es. «voce 12 Cappotto: 85,30 m²») o la riapre.",
      inputSchema: { type: "object", properties: { disegno: SCHEMA_FILTRO.disegno, nota: { type: "number", description: "numero della nota" }, stato: { type: "string", enum: ["fatta", "aperta"] }, esito: { type: "string", description: "breve resoconto di cosa hai fatto" } }, required: ["nota", "stato"] },
      execute: ({ disegno: id, nota, stato, esito }) => {
        const { c, d } = disegno(id);
        const n = notaDi(d, nota);
        const nn = { ...n, stato, ...(esito ? { esito: String(esito).slice(0, 300) } : {}) };
        setC({ ...c, disegni: c.disegni.map((x) => (x.id === d.id ? { ...x, note: x.note.map((y) => (y === n ? nn : y)) } : x)) });
        avviso("Nota " + n.num + (stato === "fatta" ? " fatta" : " riaperta"));
        return JSON.stringify({ nota: n.num, stato, esito: nn.esito });
      },
    },
  ];
}
