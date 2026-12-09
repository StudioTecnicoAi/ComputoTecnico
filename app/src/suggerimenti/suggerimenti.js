// COPIA di studiotecnico-comune/suggerimenti/suggerimenti.js (ComputoTecnico non include il sottomodulo comune/, privato): le modifiche si fanno lì e si ricopiano qui.
// Tasto «Suggerimenti» di tutte le app StudioTecnico (richiesta di Francesco, 09/12/2026): l'utente scrive un'idea,
// un miglioramento o un problema in un riquadro e lo invia, senza email e senza account. Arriva nell'entità Suggerimento
// dell'app app.studiotecnico.ai (POST /api/suggerimenti) e si legge in /admin, sezione Suggerimenti.
// Puro: qui solo le regole e la richiesta; fetch lo passa chi chiama (programma, versione online, estensione).

export const URL_SUGGERIMENTI = "https://app.studiotecnico.ai/api/suggerimenti";
export const APP_SUGGERIMENTI = ["PraticheSUAP", "ComputoTecnico", "TecnicoCSE", "PraticheDOCFA", "StudioTecnico"];
export const TIPI_SUGGERIMENTO = [
  ["funzione", "Nuova funzione"],
  ["miglioramento", "Miglioramento"],
  ["problema", "Qualcosa non va"],
  ["altro", "Altro"],
];
export const TESTO_MIN = 5;
export const TESTO_MAX = 4000;

/** Messaggio d'errore per il testo, o null se va bene. */
export function controllaTesto(testo) {
  const t = String(testo ?? "").trim();
  if (t.length < TESTO_MIN) return "Scrivi almeno qualche parola.";
  if (t.length > TESTO_MAX) return `Al massimo ${TESTO_MAX} caratteri (ora sono ${t.length}).`;
  return null;
}

/**
 * Corpo della richiesta. app: uno di APP_SUGGERIMENTI; piattaforma: desktop, online o estensione;
 * email: quella dell'account se il programma è collegato (facoltativa, mai chiesta all'utente).
 */
export function corpoSuggerimento({ app, versione, piattaforma = "desktop", tipo = "funzione", testo, email, sistema } = {}) {
  if (!APP_SUGGERIMENTI.includes(app)) throw new Error("app sconosciuta: " + app);
  const corpo = {
    app,
    testo: String(testo ?? "").trim(),
    tipo: TIPI_SUGGERIMENTO.some(([k]) => k === tipo) ? tipo : "altro",
    piattaforma: ["desktop", "online", "estensione"].includes(piattaforma) ? piattaforma : "desktop",
  };
  if (versione) corpo.versione = String(versione).slice(0, 40);
  if (sistema) corpo.sistema = String(sistema).slice(0, 120);
  if (email) corpo.email = String(email).slice(0, 160);
  return corpo;
}

/**
 * Invia il suggerimento. fetch: la funzione fetch dell'ambiente; token: quello dell'account nelle versioni online
 * (l'email diventa verificata). Restituisce { ok: true } oppure { ok: false, errore } con un messaggio per l'utente.
 */
export async function inviaSuggerimento(dati, { fetch, token, url = URL_SUGGERIMENTI } = {}) {
  const errore = controllaTesto(dati?.testo);
  if (errore) return { ok: false, errore };
  const corpo = corpoSuggerimento(dati);
  try {
    const r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
      body: JSON.stringify(corpo),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok !== false) return { ok: true };
    return { ok: false, errore: j.errore || "Non siamo riusciti a inviarlo. Riprova tra poco." };
  } catch {
    return { ok: false, errore: "Non riesco a raggiungere studiotecnico.ai: controlla la connessione e riprova. Il testo resta qui." };
  }
}
