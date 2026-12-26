// Modifiche fatte a mano in Excel nel foglio «Computo»: si confrontano le celle con il computo salvato nel file
// e si riportano prezzi, misure e testi cambiati. Quello che non si può riportare torna in «ignorate»: mai in silenzio.
import { calcola, setVoce, fmt, mostraNum } from "../calc.js";

const DIMS = ["par", "lung", "larg", "h"];
const TITOLI = { "N.": "n", Tariffa: "tar", "Designazione dei lavori": "des", "par.ug.": "par", "lung.": "lung", "larg.": "larg", "H/peso": "h", "Quantità": "q", "Prezzo €": "p", Impresa: "imp" };
const NOMI = { par: "par.ug.", lung: "lung.", larg: "larg.", h: "H/peso" };

const valore = (cell) => {
  let v = cell?.value;
  if (v && typeof v === "object" && !(v instanceof Date)) v = v.richText ? v.richText.map((t) => t.text).join("") : v.result ?? v.text ?? null;
  if (v && typeof v === "object") return null; // errori di Excel (#RIF!, #VALORE!)
  return v === "" || v === undefined ? null : v;
};
const formula = (cell) => { const v = cell?.value; return !!(v && typeof v === "object" && (v.formula || v.sharedFormula)); };
const testo = (v) => String(v ?? "").replace(/\r\n?/g, "\n").trim();
const uguali = (a, b) => (a == null || b == null ? a == b : typeof a === "number" && typeof b === "number" ? Math.abs(a - b) < 1e-9 : testo(a) === testo(b));
const breve = (t) => (testo(t).length > 40 ? testo(t).slice(0, 40) + "…" : testo(t)) || "vuoto";
const mostra = (x) => (x == null ? "vuoto" : typeof x === "number" ? mostraNum(x) : breve(x));

// blocchi del foglio: una riga con il numero della voce, le misure, il SOMMANO
function leggiBlocchi(ws) {
  let testa = 0;
  const col = {};
  for (let r = 1; r <= Math.min(ws.rowCount, 30) && !testa; r++) {
    const trovate = {};
    ws.getRow(r).eachCell((cell, k) => { const n = TITOLI[testo(valore(cell))]; if (n) trovate[n] = k; });
    if (trovate.n && trovate.des && trovate.q) { testa = r; Object.assign(col, trovate); }
  }
  if (!testa) return null;
  const blocchi = [], sciolte = [];
  let b = null;
  for (let r = testa + 1; r <= ws.rowCount; r++) {
    const riga = ws.getRow(r);
    const c = (k) => (col[k] ? riga.getCell(col[k]) : null);
    const n = valore(c("n")), des = testo(valore(c("des")));
    if (typeof n === "number") { b = { n, r, tar: valore(c("tar")), des, imp: valore(c("imp")), misure: [], somma: null }; blocchi.push(b); continue; }
    if (typeof n === "string") { b = null; continue; } // fasce e totali: celle unite che partono dalla colonna N.
    if (/^SOMMANO(\s|$)/.test(des)) {
      if (b) b.somma = { um: des.slice(7).trim(), q: valore(c("q")), qFormula: formula(c("q")), p: valore(c("p")) };
      b = null;
      continue;
    }
    const dims = Object.fromEntries(DIMS.map((k) => [k, valore(c(k))]));
    const q = valore(c("q"));
    if (!des && q == null && DIMS.every((k) => dims[k] == null)) continue;
    if (b) b.misure.push({ des, dims, q, qFormula: formula(c("q")) });
    else if (q != null || DIMS.some((k) => dims[k] != null)) sciolte.push(r);
  }
  return { col, blocchi, sciolte };
}

export function riportaModifiche(computo, ws) {
  const modifiche = [], ignorate = [];
  const letto = ws && leggiBlocchi(ws);
  if (!letto) return { computo, modifiche, ignorate: ["il foglio «Computo» non c'è più o ha le colonne cambiate: ho aperto il computo com'era all'esportazione"] };
  const { col, blocchi, sciolte } = letto;
  const rs = calcola(computo);
  const est = (computo.tipo ?? "estimativo") !== "metrico";
  let c = computo;
  const visti = new Set();
  for (const b of blocchi) {
    const r = rs[b.n - 1];
    if (!r || visti.has(b.n)) { ignorate.push(`riga ${b.r}: la voce n. ${b.n} è stata aggiunta in Excel, inseriscila nel computo`); continue; }
    visti.add(b.n);
    const v = r.v, patch = {}, nome = "voce " + b.n;
    const cambia = (campo, era, ora, che, scrivi = mostra) => { patch[campo] = ora; modifiche.push(`${nome}: ${che} ${scrivi(era)} → ${scrivi(ora)}`); };
    if (!uguali(testo(b.tar), testo(v.tariffa))) cambia("tariffa", v.tariffa, testo(b.tar), "tariffa");
    if (!uguali(b.des, testo(v.descrizione))) cambia("descrizione", v.descrizione, b.des, "descrizione");
    if (col.imp && !uguali(testo(b.imp), testo(v.impresa))) cambia("impresa", v.impresa, testo(b.imp) || undefined, "impresa");
    if (b.somma) {
      if (!uguali(b.somma.um, testo(v.um))) cambia("um", v.um, b.somma.um, "unità di misura");
      if (col.p && est) {
        const p = b.somma.p;
        if (typeof p === "number" || p == null || testo(p) === "n.p.") {
          const ora = typeof p === "number" ? p : null;
          if (!uguali(ora, v.prezzo ?? null)) cambia("prezzo", v.prezzo, ora, "prezzo", (x) => (x == null ? "n.p." : fmt(x)));
        } else ignorate.push(`${nome}: il prezzo «${breve(p)}» non è un numero`);
      }
    }
    if (col.par) {
      const misure = riportaMisure(r, b.misure, nome, modifiche, ignorate);
      if (misure) patch.misure = misure;
      if (b.somma && !b.somma.qFormula && b.somma.q !== null && !uguali(b.somma.q, r.quantita)) ignorate.push(`${nome}: la quantità totale ${mostra(b.somma.q)} è scritta a mano al posto della somma delle misure`);
    } else if (b.somma && !uguali(b.somma.q, r.quantita)) ignorate.push(`${nome}: la quantità ${mostra(b.somma.q)} non si può riportare, perché l'Excel è senza le righe di misura`);
    if (Object.keys(patch).length) c = setVoce(c, r.idx, patch);
  }
  for (const r of rs) if (!visti.has(r.n)) ignorate.push(`la voce n. ${r.n} è stata tolta in Excel: qui c'è ancora`);
  if (sciolte.length) ignorate.push(`${sciolte.length === 1 ? "la riga " + sciolte[0] + " non appartiene" : "le righe " + sciolte.slice(0, 5).join(", ") + " non appartengono"} a nessuna voce`);
  return { computo: c, modifiche, ignorate };
}

// righe di misura di una voce: null se nel foglio non è cambiato niente
function riportaMisure(r, foglio, nome, modifiche, ignorate) {
  const tutte = r.v.misure ?? [];
  // come nella stampa: le righe del tutto vuote non ci sono
  const stampate = tutte.map((m, j) => ({ m, j, f: r.righe[j] })).filter(({ m, f }) => f.desc || f.qta != null || m.vedi || f.errori);
  const senzaNote = (t) => testo(t).replace(/\s*\(misura non leggibile:[^]*\)$/, "").replace(/\s*\(vedi voce n\. \d+\)$/, "");
  const stesse = (x, f) => senzaNote(x.des) === testo(f.desc) && DIMS.every((k) => uguali(x.dims[k], f.vals[k] ?? null) || f.errori?.[k]);
  const stessaQ = (x, f) => x.qFormula || uguali(x.q, f.qta);
  const aggiorna = ({ m, j, f }, x) => {
    const o = { ...m }, riga = `${nome}, riga ${j + 1}`;
    let nuova = false;
    const des = senzaNote(x.des);
    if (des !== testo(f.desc)) { o.desc = des; nuova = true; modifiche.push(`${riga}: designazione ${breve(f.desc)} → ${breve(des)}`); }
    for (const k of DIMS) {
      const era = f.errori?.[k] ? String(m[k]) : f.vals[k] ?? null, ora = x.dims[k];
      if (uguali(ora, era) || (f.errori?.[k] && ora == null)) continue;
      if (ora != null && typeof ora !== "number") { ignorate.push(`${riga}: «${breve(ora)}» in ${NOMI[k]} non è un numero`); continue; }
      if (ora == null) delete o[k]; else o[k] = ora;
      if (m.dwg?.c === k) delete o.dwg; // non è più la misura presa dal disegno
      nuova = true;
      modifiche.push(`${riga}: ${NOMI[k]} ${mostra(era)} → ${mostra(ora)}`);
    }
    if (!x.qFormula && !nuova && !uguali(x.q, f.qta) && !f.errori) {
      if (typeof x.q === "number") { o.qta = x.q; delete o.vedi; delete o.dwg; nuova = true; modifiche.push(`${riga}: quantità ${mostra(f.qta)} → ${mostra(x.q)}`); }
      else ignorate.push(`${riga}: la quantità è stata cancellata in Excel, qui è ancora ${mostra(f.qta)}`);
    }
    return nuova ? o : m;
  };
  if (foglio.length === stampate.length) {
    const out = tutte.slice();
    stampate.forEach((s, k) => { out[s.j] = aggiorna(s, foglio[k]); });
    return out.some((m, j) => m !== tutte[j]) ? out : null;
  }
  // righe aggiunte o tolte: si riconoscono quelle uguali, poi quelle con la stessa designazione
  const libere = new Set(stampate);
  const coppie = foglio.map((x) => { const s = [...libere].find((y) => stesse(x, y.f) && stessaQ(x, y.f)); if (s) libere.delete(s); return s; });
  foglio.forEach((x, k) => {
    if (coppie[k] || !x.des) return;
    const s = [...libere].find((y) => testo(y.f.desc) === senzaNote(x.des));
    if (s) { libere.delete(s); coppie[k] = s; }
  });
  const out = foglio.map((x, k) => {
    if (coppie[k]) return aggiorna(coppie[k], x);
    const o = { desc: x.des };
    for (const d of DIMS) {
      if (typeof x.dims[d] === "number") o[d] = x.dims[d];
      else if (x.dims[d] != null) ignorate.push(`${nome}: «${breve(x.dims[d])}» in ${NOMI[d]} non è un numero`);
    }
    if (DIMS.every((d) => o[d] === undefined) && typeof x.q === "number") o.qta = x.q;
    modifiche.push(`${nome}: aggiunta la riga di misura ${breve(x.des)}`);
    return o;
  });
  for (const s of libere) modifiche.push(`${nome}: tolta la riga di misura ${breve(s.f.desc)}`);
  return out;
}
