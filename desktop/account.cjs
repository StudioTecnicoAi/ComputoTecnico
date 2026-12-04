// Collegamento del programma desktop all'account di app.studiotecnico.ai (facoltativo).
// Accesso: il programma apre nel browser la pagina /desktop dell'app con una porta locale e un codice casuale;
// confermando, il browser rimanda l'accesso a http://127.0.0.1:<porta>/accesso (non esce dal computer).
// Il token resta nel processo principale, cifrato con il portachiavi del sistema quando disponibile:
// l'interfaccia chiede solo le operazioni consentite (elenco, apertura, salvataggio dei computi, disegni).
const { app, shell, safeStorage, net } = require("electron");
const path = require("node:path");
const fsp = require("node:fs/promises");
const http = require("node:http");
const crypto = require("node:crypto");
const zlib = require("node:zlib");

const BASE = "https://app.studiotecnico.ai";
const APP_ID = "6b0c9e6bdb69535bde6323a9";
const FILE = () => path.join(app.getPath("userData"), "account.json");
const PERCORSI = /^\/api\/(desktop\/|regionali(\/|$)|abbonamento$)/;

let token = null;
let caricato = false;

async function leggiToken() {
  if (caricato) return token;
  caricato = true;
  try {
    const d = JSON.parse(await fsp.readFile(FILE(), "utf8"));
    token = d.cifrato ? safeStorage.decryptString(Buffer.from(d.t, "base64")) : d.t;
  } catch { token = null; }
  return token;
}
async function scriviToken(t) {
  token = t; caricato = true;
  if (!t) { await fsp.rm(FILE(), { force: true }); return; }
  const cifra = safeStorage.isEncryptionAvailable();
  await fsp.writeFile(FILE(), JSON.stringify(cifra ? { cifrato: true, t: safeStorage.encryptString(t).toString("base64") } : { t }), { mode: 0o600 });
}

async function richiesta(metodo, percorso, corpo, grezzo) {
  if (!PERCORSI.test(percorso)) throw new Error("operazione non consentita");
  const t = await leggiToken();
  if (!t) throw Object.assign(new Error("non hai fatto l'accesso all'account"), { codice: "accesso" });
  const headers = { Authorization: "Bearer " + t, "X-App-Id": APP_ID };
  let body;
  if (grezzo) { body = grezzo; headers["content-type"] = "application/octet-stream"; }
  else if (corpo !== undefined) { body = JSON.stringify(corpo); headers["content-type"] = "application/json"; }
  const r = await net.fetch(BASE + percorso, { method: metodo, headers, body });
  if (r.status === 401) { await scriviToken(null); throw Object.assign(new Error("l'accesso all'account è scaduto: accedi di nuovo"), { codice: "accesso" }); }
  const dati = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(dati.errore || dati.error || "richiesta non riuscita (" + r.status + ")"), { codice: r.status, aggiornato: dati.aggiornato });
  return dati;
}

// file compresso (gzip) dei computi e dei prezzari: a volte il server lo serve già decompresso
// (Content-Encoding), e la rete di Electron lo apre da sola; si decomprime solo se serve
const leggiJson = (buf) => JSON.parse((buf[0] === 0x1f && buf[1] === 0x8b ? zlib.gunzipSync(buf) : buf).toString("utf8"));

let attesa = null;
function accedi() {
  if (attesa) { shell.openExternal(attesa.url); return attesa.promessa; }
  const stato = crypto.randomBytes(24).toString("hex");
  let fine;
  const promessa = new Promise((ok, ko) => { fine = { ok, ko }; });
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://127.0.0.1");
    if (u.pathname !== "/accesso") { res.writeHead(404).end(); return; }
    const pagina = (titolo, testo) => {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><meta charset="utf-8"><title>ComputoTecnico</title><body style="font-family:system-ui,sans-serif;max-width:520px;margin:80px auto;padding:0 16px;color:#14213D"><h1 style="font-size:28px">${titolo}</h1><p style="font-size:16px;line-height:1.5">${testo}</p></body>`);
    };
    if (u.searchParams.get("stato") !== stato || !u.searchParams.get("token")) { pagina("Collegamento non valido", "Riprova da ComputoTecnico: premi di nuovo «Accedi all'account»."); return; }
    const t = u.searchParams.get("token");
    try {
      const prima = token; token = t; caricato = true;
      try { await richiesta("GET", "/api/desktop/computi"); } catch (e) { token = prima; throw e; }
      await scriviToken(t);
      pagina("Fatto!", "ComputoTecnico è collegato al tuo account. Puoi chiudere questa pagina e tornare al programma.");
      chiudi(); fine.ok(true);
    } catch (e) {
      pagina("Collegamento non riuscito", String(e.message || e));
      chiudi(); fine.ko(e);
    }
  });
  const chiudi = () => { clearTimeout(timer); server.close(); attesa = null; };
  const timer = setTimeout(() => { chiudi(); fine.ko(new Error("tempo scaduto: riprova")); }, 10 * 60 * 1000);
  server.listen(0, "127.0.0.1", () => {
    const url = `${BASE}/desktop?porta=${server.address().port}&stato=${stato}`;
    attesa = { url, promessa };
    shell.openExternal(url);
  });
  attesa = { url: null, promessa };
  return promessa;
}

// disegno salvato nell'account: scarica il modello compresso e lo restituisce già letto
async function disegno(id) {
  const { url } = await richiesta("GET", "/api/desktop/disegni/" + encodeURIComponent(id));
  const r = await net.fetch(url);
  if (!r.ok) throw new Error("disegno non raggiungibile");
  return leggiJson(Buffer.from(await r.arrayBuffer()));
}
// carica un disegno (modello già convertito) nell'account; restituisce l'id del record Disegno
async function caricaDisegno(modello) {
  const gz = zlib.gzipSync(Buffer.from(JSON.stringify(modello)));
  return (await richiesta("POST", "/api/desktop/disegni", undefined, gz)).id;
}

// prezzario regionale dell'abbonamento: link temporaneo, poi il file compresso letto qui
async function regionale(id) {
  const { url } = await richiesta("GET", "/api/regionali/" + encodeURIComponent(id));
  const r = await net.fetch(url);
  if (!r.ok) throw new Error("file del prezzario non raggiungibile");
  return leggiJson(Buffer.from(await r.arrayBuffer()));
}

async function statoAccount() {
  const t = await leggiToken();
  return { collegato: !!t, inCorso: !!attesa };
}

module.exports = { accedi, regionale, esci: () => scriviToken(null), richiesta, disegno, caricaDisegno, statoAccount };
