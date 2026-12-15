// COPIA di studiotecnico-comune/guida/guida.js (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Guida d'uso delle app StudioTecnico (richiesta di Francesco, 15/12/2026): ogni programma ha la sua guida dentro l'app
// (tasto «Guida») e la stessa guida sul sito (studiotecnico.ai/guide/<app>). Il testo sta in un file per app, nello stesso
// formato, così il sito può copiarlo così com'è.
// Puro: qui solo il formato, i controlli e la ricerca. Il riquadro React è in TastoGuida.jsx.
//
// Formato:
//   { app, versione, aggiornata: "AAAA-MM-GG", sito: "https://studiotecnico.ai/guide/…", introduzione: "…",
//     capitoli: [{ id, titolo, riassunto?, passo?, blocchi: [ … ] }] }
// Blocchi:
//   "testo"                         paragrafo
//   { h: "titolo" }                 sottotitolo
//   { elenco: ["…", "…"] }          elenco puntato
//   { passi: ["…", "…"] }           passaggi numerati, da seguire in ordine
//   { nota: "…" }                   riquadro di attenzione (cosa il programma non fa, limiti)
//   { tasti: [["Ctrl+Z", "…"]] }    tabella tasti / azioni
//   { codice: "…" }                 comandi o testo da copiare così com'è (carattere a spaziatura fissa)
//   { immagine: "chiave", alt }     schermata: la mostra solo il sito (l'app non porta immagini)
// Nel testo: **grassetto**; i nomi dei pulsanti tra « ».

export const TIPI_BLOCCO = ["p", "h", "elenco", "passi", "nota", "tasti", "codice", "immagine"];

/** Tipo di un blocco, o null se il blocco non è valido. */
export function tipoBlocco(b) {
  if (typeof b === "string") return "p";
  if (!b || typeof b !== "object") return null;
  if (typeof b.h === "string") return "h";
  if (Array.isArray(b.elenco)) return "elenco";
  if (Array.isArray(b.passi)) return "passi";
  if (typeof b.nota === "string") return "nota";
  if (Array.isArray(b.tasti)) return "tasti";
  if (typeof b.codice === "string") return "codice";
  if (typeof b.immagine === "string") return "immagine";
  return null;
}

/** Pezzi di una riga di testo: [{ testo, grassetto }]. Solo **grassetto**, niente altro markdown. */
export function pezziTesto(testo) {
  const out = [];
  const s = String(testo ?? "");
  const re = /\*\*([^*]+)\*\*/g;
  let i = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > i) out.push({ testo: s.slice(i, m.index), grassetto: false });
    out.push({ testo: m[1], grassetto: true });
    i = m.index + m[0].length;
  }
  if (i < s.length) out.push({ testo: s.slice(i), grassetto: false });
  return out;
}

/** Il testo semplice di un blocco (per la ricerca). */
export function testoBlocco(b) {
  const t = tipoBlocco(b);
  const via = (x) => String(x ?? "").replace(/\*\*/g, "");
  if (t === "p") return via(b);
  if (t === "h") return via(b.h);
  if (t === "elenco") return b.elenco.map(via).join("\n");
  if (t === "passi") return b.passi.map(via).join("\n");
  if (t === "nota") return via(b.nota);
  if (t === "tasti") return b.tasti.map(([k, v]) => `${k} ${via(v)}`).join("\n");
  if (t === "codice") return b.codice;
  if (t === "immagine") return via(b.alt);
  return "";
}

/** Errori di forma della guida (lista vuota = va bene). Lo usano i test di ogni app e del sito. */
export function controllaGuida(g) {
  const err = [];
  if (!g || typeof g !== "object") return ["guida mancante"];
  for (const k of ["app", "aggiornata"]) if (!g[k]) err.push(`manca «${k}»`);
  if (g.aggiornata && !/^\d{4}-\d{2}-\d{2}$/.test(g.aggiornata)) err.push("«aggiornata» va scritta AAAA-MM-GG");
  if (!Array.isArray(g.capitoli) || !g.capitoli.length) return [...err, "nessun capitolo"];
  const visti = new Set();
  g.capitoli.forEach((c, i) => {
    const dove = `capitolo ${i + 1}${c?.id ? ` (${c.id})` : ""}`;
    if (!c?.id || !/^[a-z0-9-]+$/.test(c.id)) err.push(`${dove}: id mancante o con caratteri non ammessi (a-z, 0-9, -)`);
    else if (visti.has(c.id)) err.push(`${dove}: id ripetuto`);
    visti.add(c?.id);
    if (!c?.titolo) err.push(`${dove}: manca il titolo`);
    if (!Array.isArray(c?.blocchi) || !c.blocchi.length) err.push(`${dove}: nessun blocco`);
    else c.blocchi.forEach((b, j) => { if (!tipoBlocco(b)) err.push(`${dove}, blocco ${j + 1}: forma sconosciuta`); });
  });
  return err;
}

const normalizza = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[«»"“”]/g, "");

/**
 * Cerca nella guida: tutte le parole devono comparire nel capitolo (titolo, riassunto o blocchi).
 * Restituisce [{ id, titolo, estratto }] nell'ordine dei capitoli; l'estratto è la prima riga che contiene una parola.
 */
export function cercaNellaGuida(g, domanda) {
  const parole = normalizza(domanda).split(/\s+/).filter((p) => p.length > 1);
  if (!parole.length) return [];
  const out = [];
  for (const c of g?.capitoli ?? []) {
    const righe = [c.titolo, c.riassunto, ...(c.blocchi ?? []).flatMap((b) => testoBlocco(b).split("\n"))].filter(Boolean);
    const tutto = normalizza(righe.join("\n"));
    if (!parole.every((p) => tutto.includes(p))) continue;
    const riga = righe.slice(1).find((r) => parole.some((p) => normalizza(r).includes(p))) ?? c.riassunto ?? "";
    out.push({ id: c.id, titolo: c.titolo, estratto: riga.length > 160 ? riga.slice(0, 157) + "…" : riga });
  }
  return out;
}

/** Capitolo da aprire per un passo dell'app (campo «passo» del capitolo), o il primo. */
export function capitoloPerPasso(g, passo) {
  const c = (g?.capitoli ?? []).find((x) => x.passo && passo && (Array.isArray(x.passo) ? x.passo.includes(passo) : x.passo === passo));
  return c?.id ?? g?.capitoli?.[0]?.id ?? null;
}
