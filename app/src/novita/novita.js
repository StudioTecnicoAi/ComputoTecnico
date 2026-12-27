// COPIA di studiotecnico-comune/novita/novita.js (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Novità dei programmi StudioTecnico: cosa è cambiato in ogni versione, da mostrare una volta dopo l'aggiornamento.
// Il testo sta in un file per app (`app/src/novita.js`); qui solo il formato, i controlli e la scelta di cosa mostrare.
// Puro: il riquadro React è in Novita.jsx.
//
// Formato: elenco di versioni, la più nuova per prima
//   { versione: "0.1.14", data: "AAAA-MM-GG", voci: [{ titolo, testo, capitolo?, solo?: "desktop"|"online" }] }
//   capitolo: id del capitolo della guida che spiega la funzione (tasto «Leggi nella guida»)

const numeri = (v) => String(v ?? "").split(".").map((x) => parseInt(x, 10) || 0);

/** Confronta due versioni «x.y.z»: positivo se a è più nuova di b. */
export function confrontaVersioni(a, b) {
  const x = numeri(a), y = numeri(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}

/** Le novità che riguardano questa piattaforma («desktop» o «online»); le versioni senza voci spariscono. */
export function novitaPer(novita, piattaforma) {
  return novita.map((r) => ({ ...r, voci: r.voci.filter((v) => !v.solo || v.solo === piattaforma) })).filter((r) => r.voci.length);
}

/**
 * Le versioni da mostrare all'avvio. vista: ultima versione di cui si sono viste le novità.
 * Senza `vista` (chi usava già il programma prima che ci fosse questo riquadro) si mostrano le ultime due versioni.
 */
export function novitaDaMostrare(novita, vista, versione) {
  const uscite = novita.filter((r) => confrontaVersioni(r.versione, versione) <= 0);
  return vista ? uscite.filter((r) => confrontaVersioni(r.versione, vista) > 0) : uscite.slice(0, 2);
}

/** Errori nel file delle novità (elenco vuoto se va bene). guida: per controllare i capitoli citati. */
export function controllaNovita(novita, { versione, guida } = {}) {
  const e = [];
  if (!novita?.length) return ["nessuna versione"];
  if (versione && novita[0].versione !== versione) e.push(`la prima versione è ${novita[0].versione}, il programma è alla ${versione}: scrivi le novità`);
  novita.forEach((r, i) => {
    if (!/^\d+\.\d+\.\d+$/.test(r.versione ?? "")) e.push(`versione non valida: ${r.versione}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data ?? "")) e.push(`${r.versione}: data non valida`);
    if (i && confrontaVersioni(novita[i - 1].versione, r.versione) <= 0) e.push(`${r.versione}: le versioni vanno dalla più nuova alla più vecchia`);
    if (!r.voci?.length) e.push(`${r.versione}: nessuna voce`);
    for (const v of r.voci ?? []) {
      if (!v.titolo || !v.testo) e.push(`${r.versione}: voce senza titolo o testo`);
      if (v.solo && !["desktop", "online"].includes(v.solo)) e.push(`${r.versione}: «solo» non valido in «${v.titolo}»`);
      if (v.capitolo && guida && !guida.capitoli.some((c) => c.id === v.capitolo)) e.push(`${r.versione}: il capitolo «${v.capitolo}» non è nella guida`);
    }
  });
  return e;
}

const chiave = (app) => "st-novita-" + app.toLowerCase();
/** Ultima versione vista: stringa, "" se mai vista, null se il browser non permette di ricordarlo (allora non si mostra niente). */
export function leggiVista(app) {
  try { return localStorage.getItem(chiave(app)) ?? ""; } catch { return null; }
}
/**
 * Segna come viste le novità fino a questa versione. Le app la chiamano anche quando parte l'introduzione
 * del primo avvio: a chi è nuovo le novità non servono.
 */
export function segnaVista(app, versione) {
  try { localStorage.setItem(chiave(app), versione); } catch {}
}
