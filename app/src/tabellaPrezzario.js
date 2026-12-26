// Prezzari da Excel o CSV: dalle righe della tabella al formato interno (descritto in importa.js).
export const pulisci = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
export const testoLungo = (s) => String(s ?? "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
export const numero = (x) => {
  if (typeof x === "number") return x;
  const t = String(x ?? "").replace(/€|\s/g, "");
  if (!t) return NaN;
  // 1.234,56 · 1234,56 · 1234.56
  return Number(/,\d{1,4}$/.test(t) ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, ""));
};
const LUNGA = 220; // oltre, nell'elenco si vede la descrizione accorciata
const accorcia = (t) => (t.length > LUNGA ? t.slice(0, LUNGA - 3) + "…" : t);
const maiuscolo = (t) => /[A-ZÀ-Ý]/.test(t) && t === t.toUpperCase();

// Le righe con codice e descrizione ma senza prezzo sono i titoli delle voci che seguono: capitoli («01 DEMOLIZIONI»)
// oppure descrizioni madri («01.01 Demolizione di tramezzi»), di cui le varianti («01.01.a») sono il seguito.
function risali(codice, titoli) {
  const out = [];
  for (let i = codice.length - 1; i > 0; i--) {
    const seg = codice[i];
    const confine = /[^A-Za-z0-9]/.test(seg) || (/[A-Za-z]/.test(seg) && /\d/.test(codice[i - 1]));
    if (confine && titoli.has(codice.slice(0, i))) out.push(codice.slice(0, i));
  }
  return out; // dal più vicino al capitolo
}
// un capitolo serve per orientarsi nell'elenco, non fa parte della descrizione della voce
function eCapitolo(cod, titolo, codice, breve) {
  if (!/^[^A-Za-z0-9]\d/.test(codice.slice(cod.length))) return false;
  if (maiuscolo(titolo) && !maiuscolo(breve)) return true;
  return /^[A-Za-z0-9]+$/.test(cod) && titolo.split(" ").length <= 2;
}

export function daTabella(righe, { rigaIntestazione, colonne, nome, sg = 1 }) {
  const lette = [], titoli = new Map();
  // se nel file i decimali hanno la virgola, «1.250» è milleduecentocinquanta
  const conVirgola = righe.some((r, i) => i > rigaIntestazione && /\d,\d{1,2}\s*€?$/.test(String(r[colonne.prezzo] ?? "").trim()));
  const prezzoDi = (x) => numero(conVirgola && typeof x === "string" && /^\D*[1-9]\d{0,2}(\.\d{3})+\D*$/.test(x) ? x.replace(/\./g, "") : x);
  for (let i = rigaIntestazione + 1; i < righe.length; i++) {
    const r = righe[i];
    const g = (k) => (colonne[k] == null ? "" : r[colonne[k]]);
    const x = { codice: pulisci(g("codice")), breve: pulisci(g("breve")), estesa: testoLungo(g("estesa")), um: pulisci(g("um")), prezzo: prezzoDi(g("prezzo")), cap: pulisci(g("capitolo")) };
    if (!x.codice || !x.breve) continue;
    if (!isNaN(x.prezzo)) lette.push(x);
    else if (!pulisci(g("prezzo")) && !titoli.has(x.codice)) titoli.set(x.codice, x);
  }
  if (!lette.length) throw new Error("nessuna voce letta: controlla le colonne scelte (servono codice, descrizione, unità di misura e prezzo)");

  const nodi = new Map(), testi = {}, capitoli = new Set(), capi = new Map();
  const nodoCapitolo = (cap) => {
    if (!capi.has(cap)) {
      const cod = "C" + String(capi.size + 1).padStart(3, "0");
      capi.set(cap, cod); nodi.set(cod, [cod, cap]);
    }
    return capi.get(cap);
  };
  const voci = lette.map((x) => {
    const sopra = risali(x.codice, titoli);
    const inCima = x.cap ? nodoCapitolo(x.cap) : "";
    // nodi dell'elenco: capitolo della colonna, poi i titoli dal più alto al più vicino
    [...sopra].reverse().forEach((cod, k, tutti) => {
      if (!nodi.has(cod)) nodi.set(cod, [cod, accorcia(titoli.get(cod).breve), k ? tutti[k - 1] : inCima]);
    });
    const vicino = sopra[0];
    if (vicino) {
      const t = titoli.get(vicino);
      if (eCapitolo(vicino, t.breve, x.codice, x.breve)) capitoli.add(vicino);
      else testi[vicino] ??= t.estesa || t.breve.length > LUNGA ? ["", t.estesa || t.breve] : [t.breve, ""];
    }
    const cap = x.cap || (sopra.length ? titoli.get(sopra.at(-1)).breve : "VOCI");
    const padre = vicino || inCima || nodoCapitolo("VOCI");
    return [x.codice, accorcia(x.breve), padre, x.um, x.prezzo, "lavorazione", cap, sg, x.estesa || (x.breve.length > LUNGA ? x.breve : "")];
  });
  if (capi.has("VOCI")) capitoli.add(capi.get("VOCI"));
  return { nome, ente: nome, anno: "", fonte: "", note: sg ? "" : "Prezzi al netto di spese generali e utile", nodi: [...nodi.values()], capitoli: [...capitoli], testi, voci };
}
