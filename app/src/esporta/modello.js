// Modello del documento stampato: una sola descrizione delle righe, usata da PDF, Excel e anteprima.
// Nessuna dipendenza: si può usare anche nell'app desktop e nel server MCP.
import { calcola, albero, CAMPI } from "../calc.js";

// ---------- aspetto del documento ----------
export const CARATTERI_PDF = [
  { id: "plex", nome: "IBM Plex Sans", file: { normal: "IBMPlexSans-Regular.ttf", bold: "IBMPlexSans-Bold.ttf", italic: "IBMPlexSans-Italic.ttf" } },
  { id: "barlow", nome: "Barlow Semi Condensed", file: { normal: "BarlowSemiCondensed-Regular.ttf", bold: "BarlowSemiCondensed-SemiBold.ttf", italic: "BarlowSemiCondensed-Regular.ttf" } },
  { id: "helvetica", nome: "Helvetica", std: "helvetica" },
  { id: "times", nome: "Times", std: "times" },
  { id: "courier", nome: "Courier", std: "courier" },
];
export const CARATTERI_EXCEL = ["Calibri", "Aptos", "Arial", "Verdana", "Tahoma", "Century Gothic", "Garamond", "Times New Roman"];

export const MODELLI = {
  neutro: { nome: "Neutro", colore_titoli: "#1F2328", colore_fasce: "#57606A", colore_righe: "#F3F4F6" },
  blu: { nome: "Blu tecnico", colore_titoli: "#14213D", colore_fasce: "#1D4E89", colore_righe: "#EEF3F9" },
  verde: { nome: "Verde", colore_titoli: "#1E3A2B", colore_fasce: "#2E7D4F", colore_righe: "#EEF6F0" },
  bordeaux: { nome: "Bordeaux", colore_titoli: "#3B1220", colore_fasce: "#8C2F39", colore_righe: "#F8EFF0" },
  sabbia: { nome: "Sabbia", colore_titoli: "#3A2E1F", colore_fasce: "#9A6B2F", colore_righe: "#F7F1E8" },
};

export const ASPETTO_BASE = {
  modello: "neutro",
  colore_titoli: "#1F2328",
  colore_fasce: "#57606A",
  colore_righe: "#F3F4F6",
  righe_alternate: false,
  carattere: "plex",
  carattere_titoli: "barlow",
  carattere_excel: "Calibri",
  dimensione: 8.5,
  formato: "a4",
  orientamento: "verticale",
  margine: 15,
  logo: null, // data URL (PNG/JPEG), ridotto
  logo_in_pagine: true,
  intestazione: "", // testo in alto a sinistra di ogni pagina (es. nome dello studio)
  piede: "", // testo in basso a sinistra
  copertina: true,
  misure: true, // righe di misura sotto ogni voce
  riepilogo: true,
  quadro_imprese: true,
  sal: true,
};

export const aspettoDi = (c, predefinito) => ({ ...ASPETTO_BASE, ...(predefinito ?? {}), ...(c?.aspetto ?? {}) });

// descrizione per l'assistente AI e per il server MCP
export const SCHEMA_ASPETTO = {
  type: "object",
  properties: {
    modello: { type: "string", enum: Object.keys(MODELLI), description: "Tavolozza di colori pronta; i colori passati insieme la sovrascrivono" },
    colore_titoli: { type: "string", description: "Colore esadecimale di titoli, copertina e fasce delle super categorie, es. #14213D" },
    colore_fasce: { type: "string", description: "Colore esadecimale delle fasce delle categorie e delle linee" },
    colore_righe: { type: "string", description: "Colore esadecimale chiaro per righe alternate e intestazioni di tabella" },
    righe_alternate: { type: "boolean" },
    carattere: { type: "string", description: "Carattere del testo nel PDF: " + CARATTERI_PDF.map((f) => f.id + " (" + f.nome + ")").join(", ") + ", oppure un carattere caricato dall'utente (utente:Nome)" },
    carattere_titoli: { type: "string", description: "Carattere dei titoli nel PDF, stessi valori di carattere" },
    carattere_excel: { type: "string", description: "Nome del carattere nell'Excel, es. " + CARATTERI_EXCEL.join(", ") },
    dimensione: { type: "number", description: "Corpo del testo in punti, da 7 a 11" },
    orientamento: { type: "string", enum: ["verticale", "orizzontale"] },
    margine: { type: "number", description: "Margini in mm, da 8 a 30" },
    intestazione: { type: "string", description: "Testo in alto su ogni pagina (es. nome e indirizzo dello studio); può andare a capo" },
    piede: { type: "string", description: "Testo in basso su ogni pagina" },
    logo_in_pagine: { type: "boolean", description: "Ripete il logo piccolo in alto su ogni pagina" },
    copertina: { type: "boolean" }, misure: { type: "boolean", description: "Stampa le righe di misura sotto ogni voce" },
    riepilogo: { type: "boolean" }, quadro_imprese: { type: "boolean" }, sal: { type: "boolean" },
  },
};

// applica una modifica: scegliere un modello porta con sé i suoi colori, salvo colori passati insieme
export function unisciAspetto(attuale, patch) {
  const p = { ...patch };
  const pal = p.modello && MODELLI[p.modello] ? { ...MODELLI[p.modello] } : {};
  delete pal.nome;
  return correggiAspetto({ ...attuale, ...pal, ...p });
}

export function correggiAspetto(a) {
  const o = { ...a };
  const hex = (x, d) => (typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x.trim()) ? x.trim().toUpperCase() : d);
  o.colore_titoli = hex(o.colore_titoli, ASPETTO_BASE.colore_titoli);
  o.colore_fasce = hex(o.colore_fasce, ASPETTO_BASE.colore_fasce);
  o.colore_righe = hex(o.colore_righe, ASPETTO_BASE.colore_righe);
  o.dimensione = Math.min(11, Math.max(7, Number(o.dimensione) || 8.5));
  o.margine = Math.min(30, Math.max(8, Number(o.margine) || 15));
  if (!["verticale", "orizzontale"].includes(o.orientamento)) o.orientamento = "verticale";
  return o;
}

// ---------- numeri all'italiana ----------
export function num(e, d = 2) {
  if (e == null || e === "" || isNaN(e)) return "";
  const neg = e < 0;
  const [r, o] = Math.abs(e).toFixed(d).split(".");
  return (neg ? "-" : "") + r.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (d ? "," + o : "");
}
const numDim = (v) => (v == null ? "" : num(v, Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 ? 3 : 2));

// ---------- modello ----------
export function modello(c) {
  const est = (c.tipo ?? "estimativo") !== "metrico";
  const rs = calcola(c);
  const alb = albero(rs);
  const i = c.intestazione ?? {};
  const haImprese = (c.imprese?.length ?? 0) > 0 || c.voci.some((v) => v.impresa);
  const qe = c.quadro_economico ?? (haImprese || /QUADRO ECONOMICO/i.test(i.titolo ?? ""));
  const totale = Math.round(rs.reduce((a, r) => a + (r.importo ?? 0), 0) * 100) / 100;
  const pulito = (x) => (x && !/\.{3}/.test(x) ? x : "");

  // righe del computo, nell'ordine di stampa
  const righe = [], errori = [];
  const multiSup = alb.length > 1 || (alb[0] && alb[0].nome !== "LAVORI");
  for (const s of alb) {
    if (multiSup) righe.push({ tipo: "sup", codice: "S" + s.num, testo: s.nome, importo: s.tot, gruppo: s.nome });
    for (const k of s.figli) {
      righe.push({ tipo: "cat", codice: "C" + k.num, testo: k.nome, importo: k.tot, gruppo: s.nome + "/" + k.nome });
      const voci = (vv) => {
        for (const r of vv) {
          righe.push({ tipo: "voce", n: r.n, tariffa: r.v.tariffa ?? "", testo: r.v.descrizione ?? "", impresa: r.v.impresa ?? "", um: r.v.um ?? "", id: r.v.id });
          r.righe.forEach((f, j) => {
            const m = r.v.misure[j] ?? {};
            const dims = {};
            for (const [kk] of CAMPI) dims[kk] = f.vals[kk];
            const errore = f.errori ? Object.values(f.errori).join("; ") : "";
            if (errore) errori.push({ n: r.n, riga: j + 1, id: r.v.id, testo: errore });
            const testo = f.vediN ? (f.desc ? f.desc + " " : "") + "(vedi voce n. " + f.vediN + ")" : f.desc;
            righe.push({ tipo: "misura", riga: j, vedi: f.vediN ? m.vedi : undefined, diretta: !f.vediN && Object.hasOwn(m, "qta") && m.qta != null && m.qta !== "", errore, illeggibili: Object.fromEntries(Object.keys(f.errori ?? {}).map((kk) => [kk, String(m[kk])])), testo: errore ? (testo ? testo + " " : "") + "(misura non leggibile: " + errore + ")" : testo, dims, qta: f.qta, formula: f.formule, testoDims: Object.fromEntries(Object.entries(dims).map(([a, b]) => [a, numDim(b)])), negativa: (f.qta ?? 0) < 0, vuota: !f.desc && f.qta == null && !m.vedi && !errore });
          });
          righe.push({ tipo: "sommano", n: r.n, id: r.v.id, um: r.v.um ?? "", qta: r.quantita, prezzo: est ? r.v.prezzo ?? null : null, importo: r.importo, np: est && r.v.prezzo == null });
        }
      };
      voci(k.voci);
      for (const u of k.figli) {
        righe.push({ tipo: "sub", testo: u.nome, importo: u.tot });
        voci(u.voci);
      }
      righe.push({ tipo: "totcat", testo: "Totale " + k.nome, importo: k.tot, gruppo: s.nome + "/" + k.nome });
    }
    if (multiSup) righe.push({ tipo: "totsup", testo: "Totale " + s.nome, importo: s.tot, gruppo: s.nome });
  }

  // riepiloghi
  const riepSup = alb.map((s) => ({ codice: "S" + s.num, testo: s.nome, importo: s.tot }));
  const riepCat = [];
  for (const s of alb) for (const k of s.figli) riepCat.push({ codice: "C" + k.num, testo: k.nome, sup: s.nome, importo: k.tot });
  const nSup = alb.length;
  const riepiloghi = c.riepilogo ?? (nSup > 1 ? ["supercategorie"] : ["categorie"]);

  // quadro economico per impresa
  const imprese = [];
  if (qe && est) {
    const nomi = [...new Set([...(c.imprese ?? []).map((x) => (typeof x === "string" ? x : x.nome)), ...rs.map((r) => r.v.impresa || "")])];
    for (const nome of nomi) {
      const voci = rs.filter((r) => (r.v.impresa || "") === nome);
      if (!voci.length) continue;
      const perCat = [];
      for (const r of voci) {
        let x = perCat.find((p) => p.testo === r.cat && p.sup === r.supcat);
        if (!x) perCat.push((x = { testo: r.cat, sup: r.supcat, importo: 0 }));
        x.importo += r.importo ?? 0;
      }
      perCat.forEach((p) => (p.importo = Math.round(p.importo * 100) / 100));
      imprese.push({ nome: nome || "Senza impresa", categorie: perCat, importo: Math.round(voci.reduce((a, r) => a + (r.importo ?? 0), 0) * 100) / 100 });
    }
  }

  // SAL: importi eseguiti (progressivi) per categoria e per impresa
  const sal = (c.sal ?? []).map((s, k) => {
    const perCat = riepCat.map((x) => {
      const rr = rs.filter((r) => r.cat === x.testo && r.supcat === x.sup);
      const ese = Math.round(rr.reduce((a, r) => a + (r.salI[k] ?? 0), 0) * 100) / 100;
      return { ...x, eseguito: ese };
    });
    const perImp = imprese.map((x) => {
      const rr = rs.filter((r) => (r.v.impresa || "Senza impresa") === x.nome || (!r.v.impresa && x.nome === "Senza impresa"));
      return { nome: x.nome, importo: x.importo, eseguito: Math.round(rr.reduce((a, r) => a + (r.salI[k] ?? 0), 0) * 100) / 100 };
    });
    const eseguito = Math.round(rs.reduce((a, r) => a + (r.salI[k] ?? 0), 0) * 100) / 100;
    const prec = k > 0 ? Math.round(rs.reduce((a, r) => a + (r.salI[k - 1] ?? 0), 0) * 100) / 100 : 0;
    return { n: k + 1, data: s.data ?? "", perCat, perImp, eseguito, precedente: prec };
  });

  return {
    est, qe, totale, righe, errori, riepSup, riepCat, riepiloghi, imprese, sal, multiSup,
    nuovaPagina: c.nuova_pagina ?? "nessuna",
    titolo: pulito(i.titolo) || (qe ? "QUADRO ECONOMICO" : est ? "COMPUTO METRICO ESTIMATIVO" : "COMPUTO METRICO"),
    titoloLavori: c.titolo_lavori || "",
    oggetto: pulito(i.oggetto), committente: pulito(i.committente), comune: pulito(i.comune), provincia: pulito(i.provincia),
    data: pulito(i.data), tecnico: pulito(i.tecnico), firma: pulito(i.firma_cover) || (i.tecnico ? "IL TECNICO" : ""),
    nomeFile: (c.nome_file || i.oggetto || "computo").replace(/[\\/:*?"<>|]+/g, " ").trim() || "computo",
  };
}
