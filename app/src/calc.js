// Logica del computo: identica all'Editor computi (stessi arrotondamenti del generatore PriMus)
export function arr2(e) {
  const t = Math.round(e * 1e9) / 1e9;
  return ((Math.sign(t) || 1) * Math.round(Math.abs(t) * 100 + 1e-9)) / 100;
}
// numeri come si scrivono a mano: 1.250,50 · 1´250,50 · 1.250.000 · 4,20 · 4.20 (tornano col punto decimale)
const MIGLIAIA = /^[1-9]\d{0,2}\.\d{3}$/; // «1.250»: milleduecentocinquanta o 1,250?
function numeroPulito(x) {
  if (/^\d{1,3}(\.\d{3})+,\d*$/.test(x) || /^\d{1,3}(\.\d{3}){2,}$/.test(x)) return x.replace(/\./g, "").replace(",", ".");
  if (/^\d{1,3}(,\d{3})+\.\d*$/.test(x)) return x.replace(/,/g, "");
  return x.replace(/,/g, ".");
}
const puliti = (t) => t.replace(/\s+/g, "").replace(/(\d)[´'’](?=\d{3})/g, "$1").replace(/\d[\d.,]*/g, numeroPulito);
function valuta(e) {
  const t = puliti(e).replace(/,/g, ".").replace(/(^|[^\d)])\.(\d)/g, "$10.$2");
  if (!/^[0-9.+\-*/()]+$/.test(t)) throw new Error("Espressione non valida: " + e);
  let n = 0;
  const r = () => t[n];
  const o = () => {
    if (r() === "(") { n++; const c = l(); if (t[n++] !== ")") throw new Error("Parentesi"); return c; }
    if (r() === "-") { n++; return -o(); }
    if (r() === "+") { n++; return o(); }
    const u = /^\d*\.?\d+|^\d+\.?/.exec(t.slice(n));
    if (!u) throw new Error("Espressione non valida: " + e);
    n += u[0].length;
    return parseFloat(u[0]);
  };
  const i = () => { let u = o(); while (r() === "*" || r() === "/") { const c = t[n++], v = o(); u = c === "*" ? u * v : u / v; } return u; };
  const l = () => { let u = i(); while (r() === "+" || r() === "-") { const c = t[n++], v = i(); u = c === "+" ? u + v : u - v; } return u; };
  const s = l();
  if (n !== t.length) throw new Error("Espressione non valida: " + e);
  return s;
}
export function leggiValore(e) {
  if (e == null || e === "") return [null, null];
  if (typeof e === "number") return [e, null];
  const t = String(e).trim();
  if (MIGLIAIA.test(t.replace(/^-/, ""))) throw new Error("Numero ambiguo: " + t);
  const n = valuta(t);
  const f = /[+\-*/()]/.test(t.replace(/^-/, ""));
  return [n, f ? t : null];
}
// null se la misura si legge, altrimenti che cosa non va, da mostrare all'utente
export function problemaMisura(e) {
  if (e == null || e === "" || typeof e === "number") return null;
  const t = String(e).trim();
  try { leggiValore(t); return null; } catch {
    return MIGLIAIA.test(t.replace(/^-/, "")) ? `«${t}» può essere ${t.replace(".", "")} o ${mostraNum(Number(t))}: scrivilo in uno dei due modi` : `«${t}» non è un numero`;
  }
}
export const CAMPI = [["par", "par.ug."], ["lung", "lung."], ["larg", "larg."], ["h", "H/peso"]];

export function calcola(c) {
  const est = (c.tipo ?? "estimativo") !== "metrico";
  const perId = {};
  const out = [];
  c.voci.forEach((v, idx) => {
    const righe = (v.misure ?? []).map((g) => {
      const f = { desc: g.desc ?? "", vals: {}, formule: {}, qta: null, dwg: g.dwg };
      for (const k of ["par", "lung", "larg", "h"]) {
        try { const [C, w] = leggiValore(g[k]); if (C !== null) { f.vals[k] = C; if (w) f.formule[k] = w; } } catch { (f.errori ??= {})[k] = problemaMisura(g[k]); }
      }
      const prod = Object.values(f.vals).reduce((a, b) => a * b, 1);
      if (g.vedi) {
        const k = perId[g.vedi];
        f.vediN = k?.n; f.vediErr = !k; f.qta = k ? k.quantita * prod : null;
      } else if (g.qta !== undefined && g.qta !== null && g.qta !== "") {
        try { f.qta = leggiValore(g.qta)[0]; } catch { (f.errori ??= {}).qta = problemaMisura(g.qta); }
      } else if (Object.keys(f.vals).length) f.qta = prod;
      // una misura che non si legge non vale 1: la riga resta fuori dal totale finché non la si corregge
      f.qta = f.errori || f.qta === null ? null : arr2(f.qta);
      return f;
    });
    const quantita = Math.round(righe.reduce((a, f) => a + (f.qta ?? 0), 0) * 100) / 100;
    // SAL: quantità progressive per riga di misura (stesse colonne par/lung/larg/H del foglio Excel)
    const nSal = c.sal?.length ?? 0;
    const salQ = [], salI = [];
    for (let k = 0; k < nSal; k++) {
      let q = 0, alcuna = false;
      (v.misure ?? []).forEach((m) => {
        const q1 = qtaSal(m, k);
        if (q1 != null) { q += q1; alcuna = true; }
      });
      q = Math.round(q * 100) / 100;
      salQ.push(alcuna ? q : 0);
      salI.push(v.prezzo != null && est ? arr2(q * v.prezzo) : 0);
    }
    const errori = righe.filter((f) => f.errori).length;
    const r = {
      v, idx, errori, n: idx + 1,
      supcat: v.supcat || "LAVORI", cat: v.cat || "VARIE", subcat: v.subcat || "",
      righe, quantita, salQ, salI,
      importo: v.prezzo != null && est ? arr2(quantita * v.prezzo) : null,
    };
    if (v.id) perId[v.id] = r;
    out.push(r);
  });
  return out;
}
export const totale = (rs) => Math.round(rs.reduce((a, r) => a + (r.importo ?? 0), 0) * 100) / 100;

export function fmt(e, d = 2) {
  if (e == null || isNaN(e)) return "";
  const neg = e < 0;
  const [r, o] = Math.abs(e).toFixed(d).split(".");
  return (neg ? "-" : "") + r.replace(/\B(?=(\d{3})+(?!\d))/g, "´") + (d ? "," + o : "");
}

export function albero(rs) {
  const sup = [], cat = [], radici = [];
  for (const r of rs) {
    if (!sup.includes(r.supcat)) sup.push(r.supcat);
    if (!cat.includes(r.cat)) cat.push(r.cat);
    let l = radici.find((u) => u.nome === r.supcat);
    if (!l) { l = { nome: r.supcat, num: sup.indexOf(r.supcat) + 1, tot: 0, figli: [], voci: [] }; radici.push(l); }
    let s = l.figli.find((u) => u.nome === r.cat);
    if (!s) { s = { nome: r.cat, num: cat.indexOf(r.cat) + 1, tot: 0, figli: [], voci: [] }; l.figli.push(s); }
    if (r.subcat) {
      let u = s.figli.find((c) => c.nome === r.subcat);
      if (!u) { u = { nome: r.subcat, num: s.figli.length + 1, tot: 0, figli: [], voci: [] }; s.figli.push(u); }
      u.voci.push(r);
    } else s.voci.push(r);
  }
  const tot = (i) => (i.tot = Math.round((i.voci.reduce((a, s) => a + (s.importo ?? 0), 0) + i.figli.reduce((a, s) => a + tot(s), 0)) * 100) / 100);
  radici.forEach(tot);
  return radici;
}

const clona = (e) => JSON.parse(JSON.stringify(e));
export function nuovoId(c) {
  let t = 0;
  for (const v of c.voci) { const r = /^v(\d+)$/.exec(v.id ?? ""); if (r) t = Math.max(t, +r[1]); }
  return "v" + (t + 1);
}
// riordina le voci secondo l'albero e assegna gli id mancanti
export function normalizza(e) {
  const t = { ...e, voci: e.voci.map((o) => ({ ...o })) };
  for (const o of t.voci) if (!o.id) o.id = nuovoId(t);
  // l'ordine dei gruppi segue gli elenchi (super categorie, ordine capitoli, sottocategorie) quando ci sono
  const pos = (arr, x) => { const i = (arr ?? []).indexOf(x); return i < 0 ? 1e6 : i; };
  const prima = new Map();
  t.voci.forEach((v, i) => { for (const k of ["s:" + (v.supcat || "LAVORI"), "c:" + (v.supcat || "LAVORI") + "/" + (v.cat || "VARIE")]) if (!prima.has(k)) prima.set(k, i); });
  const chiave = (v, i) => [
    pos(t.supercategorie, v.supcat), prima.get("s:" + (v.supcat || "LAVORI")),
    pos(t.ordine_capitoli, v.cat || "VARIE"), prima.get("c:" + (v.supcat || "LAVORI") + "/" + (v.cat || "VARIE")),
    v.subcat ? 1 : 0, pos(t.sottocategorie, v.subcat), i];
  const idx = t.voci.map((v, i) => [chiave(v, i), i]);
  idx.sort((a, b) => { for (let k = 0; k < a[0].length; k++) if (a[0][k] !== b[0][k]) return a[0][k] - b[0][k]; return 0; });
  t.voci = idx.map(([, i]) => t.voci[i]);
  const ord = [];
  const vis = (o) => { o.figli.forEach(vis); o.voci.forEach((i) => ord.push(i.idx)); };
  albero(calcola(t)).forEach(vis);
  return { ...t, voci: ord.map((o) => t.voci[o]) };
}
export function setVoce(c, i, patch) {
  const voci = c.voci.slice();
  const o = { ...voci[i], ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete o[k];
  voci[i] = o;
  return { ...c, voci };
}
export function setMisura(c, i, j, patch) {
  const m = (c.voci[i].misure ?? []).slice();
  const o = { ...m[j], ...patch };
  for (const k of Object.keys(patch)) if (patch[k] === undefined) delete o[k];
  m[j] = o;
  return setVoce(c, i, { misure: m });
}
export const aggiungiMisura = (c, i, riga = { desc: "", par: 1 }) => setVoce(c, i, { misure: [...(c.voci[i].misure ?? []), riga] });
export const aggiungiMisure = (c, i, righe) => {
  const m = (c.voci[i].misure ?? []).filter((r) => Object.keys(r).length && (r.desc || r.par !== 1 || r.lung != null || r.larg != null || r.h != null || r.qta != null || r.vedi));
  return setVoce(c, i, { misure: [...m, ...righe] });
};
export const togliMisura = (c, i, j) => setVoce(c, i, { misure: (c.voci[i].misure ?? []).filter((_, k) => k !== j) });
export const togliVoce = (c, i) => ({ ...c, voci: c.voci.filter((_, k) => k !== i) });
export function duplicaVoce(c, i) {
  const n = clona(c.voci[i]);
  n.id = nuovoId(c); delete n.n_orig;
  const voci = c.voci.slice(); voci.splice(i + 1, 0, n);
  return [{ ...c, voci }, i + 1];
}
export function nuovaVoce(c, pos) {
  const n = { id: nuovoId(c), supcat: pos.supcat, cat: pos.cat ?? "NUOVO CAPITOLO", tariffa: "", descrizione: "", um: "", prezzo: null, misure: [{ desc: "", par: 1 }] };
  if (pos.subcat) n.subcat = pos.subcat;
  if (c.imprese?.length === 1) { const i = c.imprese[0]; n.impresa = typeof i === "string" ? i : i.nome; }
  const voci = c.voci.slice();
  let o = -1;
  voci.forEach((v, l) => {
    if ((v.supcat || "LAVORI") === n.supcat && (v.cat || "VARIE") === n.cat && (pos.subcat === undefined || (v.subcat || "") === (pos.subcat || ""))) o = l;
  });
  if (o < 0) voci.forEach((v, l) => { if ((v.supcat || "LAVORI") === n.supcat) o = l; });
  o = o < 0 ? voci.length : o + 1;
  voci.splice(o, 0, n);
  return [{ ...c, voci }, o];
}
// sposta una voce di una posizione dentro lo stesso gruppo
export function spostaVoce(c, i, d) {
  const v = c.voci[i];
  const stesso = (w) => (w.supcat || "LAVORI") === (v.supcat || "LAVORI") && (w.cat || "VARIE") === (v.cat || "VARIE") && (w.subcat || "") === (v.subcat || "");
  let j = i + d;
  while (j >= 0 && j < c.voci.length && !stesso(c.voci[j])) j += d;
  if (j < 0 || j >= c.voci.length) return c;
  const voci = c.voci.slice();
  [voci[i], voci[j]] = [voci[j], voci[i]];
  return { ...c, voci };
}
// sposta un gruppo (percorso [sup] | [sup,cat] | [sup,cat,sub]) su/giù
export function spostaGruppo(c, path, d) {
  const o = albero(calcola(c));
  let liv = o;
  for (let f = 0; f < path.length - 1; f++) liv = liv.find((h) => h.nome === path[f]).figli;
  const l = liv.findIndex((f) => f.nome === path.at(-1)), s = l + d;
  if (l < 0 || s < 0 || s >= liv.length) return c;
  [liv[l], liv[s]] = [liv[s], liv[l]];
  const ord = [];
  const vis = (f) => { f.figli.forEach(vis); f.voci.forEach((h) => ord.push(h.idx)); };
  o.forEach(vis);
  const voci = ord.map((f) => c.voci[f]);
  let g = c.ordine_capitoli;
  if (path.length === 2 && g) {
    const f = [];
    voci.forEach((h) => { const k = h.cat || "VARIE"; if (!f.includes(k)) f.push(k); });
    g = [...f, ...g.filter((h) => !f.includes(h))];
  }
  const riordina = (lst, campo) => {
    if (!lst) return lst;
    const f = [];
    voci.forEach((h) => { const k = h[campo]; if (k && !f.includes(k)) f.push(k); });
    const pos = f.filter((x) => lst.includes(x));
    let n = 0;
    return lst.map((x) => (pos.includes(x) ? pos[n++] : x));
  };
  const extra = {};
  if (path.length === 1 && c.supercategorie) extra.supercategorie = riordina(c.supercategorie, "supcat");
  if (path.length === 3 && c.sottocategorie) extra.sottocategorie = riordina(c.sottocategorie, "subcat");
  return { ...c, voci, ...(g ? { ordine_capitoli: g } : {}), ...extra };
}
export function rinominaGruppo(c, path, nome) {
  nome = nome.trim().toUpperCase();
  if (!nome) return c;
  const [r, o, i] = path;
  const voci = c.voci.map((u) =>
    (u.supcat || "LAVORI") !== r ? u
      : path.length === 1 ? { ...u, supcat: nome }
      : (u.cat || "VARIE") !== o ? u
      : path.length === 2 ? { ...u, cat: nome }
      : (u.subcat || "") !== i ? u : { ...u, subcat: nome });
  const s = path.length === 2 && c.ordine_capitoli ? c.ordine_capitoli.map((u) => (u === o ? nome : u)) : c.ordine_capitoli;
  const extra = {};
  if (path.length === 1 && c.supercategorie) extra.supercategorie = c.supercategorie.map((u) => (u === r ? nome : u));
  if (path.length === 3 && c.sottocategorie) extra.sottocategorie = c.sottocategorie.map((u) => (u === i ? nome : u));
  return { ...c, voci, ...(s ? { ordine_capitoli: s } : {}), ...extra };
}
// testo scritto in una cella delle misure: numero quando si legge senza dubbi, altrimenti resta il testo (espressioni comprese)
export function testoNumero(e) {
  const t = e.trim();
  if (!t) return undefined;
  if (MIGLIAIA.test(t.replace(/^-/, ""))) return t;
  const n = puliti(t);
  return /^-?\d+(\.\d+)?$/.test(n) ? Number(n) : t;
}
export const valido = (e) => problemaMisura(e) === null;
export const mostraNum = (e) => (e == null ? "" : typeof e === "number" ? String(e).replace(".", ",") : String(e));
// prezzo scritto o incollato: undefined se vuoto, NaN se non si legge. Qui «1.250» è sempre milleduecentocinquanta
export function leggiPrezzo(e) {
  if (!e.trim()) return undefined;
  const t = e.replace(/€|euro?\b/gi, "").trim();
  if (MIGLIAIA.test(t.replace(/^-/, ""))) return Number(t.replace(".", ""));
  const n = puliti(t);
  return /^-?(\d+\.?\d*|\.\d+)$/.test(n) ? Number(n) : NaN;
}
// copia senza i collegamenti al disegno, per il generatore Excel/PDF
export function perGeneratore(c) {
  const o = clona(c);
  delete o.disegni;
  // con imprese assegnate il generatore produce il quadro economico (colonna IMPRESA e foglio per impresa)
  if (o.quadro_economico === undefined && ((o.imprese?.length ?? 0) > 0 || o.voci.some((v) => v.impresa))) o.quadro_economico = true;
  delete o.supercategorie;
  delete o.sottocategorie;
  for (const v of o.voci) { delete v.rif_prezzario; for (const m of v.misure ?? []) delete m.dwg; }
  return o;
}

// ---------- elenchi di super categorie, categorie, sottocategorie e imprese ----------
export const CATEGORIE_PREDEFINITE = ["NOTE", "IMPIANTO CANTIERE", "RIMOZIONI", "DEMOLIZIONI", "SCAVI", "OPERE STRUTTURALI", "MURATURE E TRAMEZZATURE",
  "OPERE DI CARTONGESSO", "ISOLAMENTI E IMPERMEABILIZZAZIONI", "SOTTOFONDI E MASSETTI", "CANNE E SCARICHI", "INTONACI", "MANTI DI COPERTURA",
  "OPERE DI LATTONERIA", "PAVIMENTI E RIVESTIMENTI", "OPERE IN PIETRA", "OPERE IN FERRO", "OPERE IN VETRO", "SERRAMENTI ESTERNI", "SERRAMENTI INTERNI",
  "OPERE DA PITTORE", "SISTEMAZIONI ESTERNE", "IMPIANTO ELETTRICO E FOTOVOLTAICO", "IMPIANTO IDRICO-SANITARIO", "IMPIANTO DI RISCALDAMENTO",
  "IMPIANTO DI CONDIZIONAMENTO", "ASSISTENZE MURARIE", "SPESE TECNICHE E ONERI"];
// tipo: sup | cat | sub | imp
export const CAMPO = { sup: "supcat", cat: "cat", sub: "subcat", imp: "impresa" };
const CHIAVE = { sup: "supercategorie", cat: "ordine_capitoli", sub: "sottocategorie", imp: "imprese" };
const nomeImp = (x) => (typeof x === "string" ? x : x.nome);
export function lista(c, tipo) {
  const base = (c[CHIAVE[tipo]] ?? []).map((x) => (tipo === "imp" ? nomeImp(x) : x));
  const usati = c.voci.map((v) => v[CAMPO[tipo]]).filter(Boolean);
  return [...new Set([...base, ...usati])];
}
export function usoDi(c, tipo, nome) {
  return c.voci.filter((v) => v[CAMPO[tipo]] === nome).length;
}
function salvaLista(c, tipo, nomi) {
  if (tipo !== "imp") return { ...c, [CHIAVE[tipo]]: nomi };
  const vecchie = new Map((c.imprese ?? []).map((x) => [nomeImp(x), typeof x === "string" ? { nome: x } : x]));
  return { ...c, imprese: nomi.map((n) => vecchie.get(n) ?? { nome: n }) };
}
export function aggiungiALista(c, tipo, nome) {
  nome = tipo === "imp" ? nome.trim() : nome.trim().toUpperCase();
  if (!nome) return c;
  const l = lista(c, tipo);
  if (l.includes(nome)) return c;
  return salvaLista(c, tipo, [...l, nome]);
}
export function togliDaLista(c, tipo, nome) {
  if (usoDi(c, tipo, nome)) return c;
  return salvaLista(c, tipo, lista(c, tipo).filter((x) => x !== nome));
}
export function spostaInLista(c, tipo, nome, d) {
  const l = lista(c, tipo);
  const i = l.indexOf(nome), j = i + d;
  if (i < 0 || j < 0 || j >= l.length) return c;
  [l[i], l[j]] = [l[j], l[i]];
  return normalizza(salvaLista(c, tipo, l));
}
export function rinominaInLista(c, tipo, vecchio, nuovo) {
  nuovo = tipo === "imp" ? nuovo.trim() : nuovo.trim().toUpperCase();
  if (!nuovo || nuovo === vecchio) return c;
  const l = lista(c, tipo);
  if (l.includes(nuovo)) return c;
  const campo = CAMPO[tipo];
  const voci = c.voci.map((v) => (v[campo] === vecchio ? { ...v, [campo]: nuovo } : v));
  if (tipo === "imp") {
    const y = salvaLista({ ...c, voci }, tipo, l);
    return { ...y, imprese: y.imprese.map((x) => (x.nome === vecchio ? { ...x, nome: nuovo } : x)) };
  }
  return normalizza(salvaLista({ ...c, voci }, tipo, l.map((x) => (x === vecchio ? nuovo : x))));
}
export function attivitaImpresa(c, nome, attivita) {
  const l = lista(c, "imp");
  const y = salvaLista(c, "imp", l);
  return { ...y, imprese: y.imprese.map((x) => (x.nome === nome ? { ...x, attivita: attivita || undefined } : x)) };
}

// sposta la voce con id davanti a un'altra voce ({tipo:"voce", id}) o in fondo a un gruppo ({tipo:"gruppo", p:{supcat, cat?, subcat?}})
const stessoGruppo = (v, p) => (v.supcat || "LAVORI") === p.supcat && (p.cat === undefined || (v.cat || "VARIE") === p.cat) && (p.subcat === undefined || (v.subcat || "") === p.subcat);
export function spostaVoceA(c, id, dest) {
  const da = c.voci.findIndex((v) => v.id === id);
  if (da < 0) return c;
  const voci = c.voci.slice();
  const [v0] = voci.splice(da, 1);
  const v = { ...v0 };
  let a;
  if (dest.tipo === "voce") {
    if (dest.id === id) return c;
    a = voci.findIndex((x) => x.id === dest.id);
    if (a < 0) return c;
    const t = voci[a];
    if (t.supcat) v.supcat = t.supcat; else delete v.supcat;
    v.cat = t.cat;
    if (t.subcat) v.subcat = t.subcat; else delete v.subcat;
  } else {
    const p = dest.p;
    if (p.supcat === "LAVORI" && !c.voci.some((x) => x.supcat === "LAVORI")) delete v.supcat; else v.supcat = p.supcat;
    if (p.cat !== undefined) { v.cat = p.cat; if (p.subcat) v.subcat = p.subcat; else delete v.subcat; }
    a = -1;
    voci.forEach((x, k) => { if (stessoGruppo(x, { supcat: p.supcat, cat: p.cat, subcat: p.cat === undefined ? undefined : p.subcat || "" })) a = k; });
    if (a < 0) voci.forEach((x, k) => { if ((x.supcat || "LAVORI") === p.supcat) a = k; });
    a = a < 0 ? da : a + 1;
  }
  voci.splice(a, 0, v);
  return normalizza({ ...c, voci });
}

// ---------- SAL ----------
export function qtaSal(m, k) {
  const d = m.sal?.[k];
  if (!d) return null;
  let p = 1, n = 0;
  for (const kk of ["par", "lung", "larg", "h"]) {
    if (d[kk] == null || d[kk] === "") continue;
    try { const [x] = leggiValore(d[kk]); if (x != null) { p *= x; n++; } } catch { return null; }
  }
  return n ? arr2(p) : null;
}
export function setSalRiga(c, i, j, k, patch) {
  const m = c.voci[i].misure?.[j];
  if (!m) return c;
  const sal = (m.sal ?? []).slice();
  while (sal.length <= k) sal.push(null);
  const d = { ...(sal[k] ?? {}), ...patch };
  for (const kk of Object.keys(d)) if (d[kk] === undefined || d[kk] === "") delete d[kk];
  sal[k] = Object.keys(d).length ? d : null;
  return setMisura(c, i, j, { sal: sal.some(Boolean) ? sal : undefined });
}
const dimsDi = (m) => { const d = {}; for (const kk of ["par", "lung", "larg", "h"]) if (m[kk] != null && m[kk] !== "") d[kk] = m[kk]; return d; };
// tutta la voce eseguita nel SAL k (copia le misure del computo) oppure azzerata
export function salVoceCompleta(c, i, k, completa) {
  let y = c;
  (c.voci[i].misure ?? []).forEach((m, j) => {
    const d = completa ? dimsDi(m) : {};
    const cur = y.voci[i].misure[j];
    const sal = (cur.sal ?? []).slice();
    while (sal.length <= k) sal.push(null);
    sal[k] = completa && Object.keys(d).length ? d : null;
    y = setMisura(y, i, j, { sal: sal.some(Boolean) ? sal : undefined });
  });
  return y;
}
export const copiaDimsRiga = (m) => dimsDi(m);
// nuovo SAL: parte dalle quantità del SAL precedente (sono progressive)
export function nuovoSal(c, data) {
  const n = c.sal?.length ?? 0;
  const voci = c.voci.map((v) => {
    if (!n || !(v.misure ?? []).some((m) => m.sal?.[n - 1])) return v;
    return { ...v, misure: v.misure.map((m) => {
      if (!m.sal?.[n - 1]) return m;
      const sal = m.sal.slice(); while (sal.length < n) sal.push(null);
      sal[n] = { ...m.sal[n - 1] };
      return { ...m, sal };
    }) };
  });
  return { ...c, voci, sal: [...(c.sal ?? []), { data }] };
}
export function togliUltimoSal(c) {
  const n = c.sal?.length ?? 0;
  if (!n) return c;
  const voci = c.voci.map((v) => (!(v.misure ?? []).some((m) => m.sal) ? v : { ...v, misure: v.misure.map((m) => {
    if (!m.sal) return m;
    const sal = m.sal.slice(0, n - 1);
    const o = { ...m };
    if (sal.some(Boolean)) o.sal = sal; else delete o.sal;
    return o;
  }) }));
  const sal = c.sal.slice(0, -1);
  const y = { ...c, voci, sal };
  if (!sal.length) delete y.sal;
  return y;
}
