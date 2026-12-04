// Aggiornamenti del programma: controlla l'ultima release su GitHub, la scarica e la installa.
// Windows: installatore in modalità silenziosa, poi il programma si riapre da solo.
// Linux (AppImage): sostituisce il file e riparte. Mac: il programma non è firmato da Apple, quindi
// si scarica il .dmg e lo si apre: basta trascinare ComputoTecnico in Applicazioni.
const { app, dialog, shell, net } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const { spawn } = require("node:child_process");

const REPO = "StudioTecnicoAi/ComputoTecnico";
const PAGINA = "https://github.com/" + REPO + "/releases/latest";
const FILE_STATO = () => path.join(app.getPath("userData"), "aggiornamenti.json");
const GIORNO = 24 * 3600 * 1000;

const numeri = (v) => String(v).replace(/^v/, "").split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
function piuNuova(a, b) {
  const x = numeri(a), y = numeri(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}
const leggiStato = async () => { try { return JSON.parse(await fsp.readFile(FILE_STATO(), "utf8")); } catch { return {}; } };
const scriviStato = (s) => fsp.writeFile(FILE_STATO(), JSON.stringify(s)).catch(() => {});

function nomeFile() {
  if (process.platform === "win32") return "ComputoTecnico-win-x64.exe";
  if (process.platform === "darwin") return process.arch === "arm64" ? "ComputoTecnico-mac-arm64.dmg" : "ComputoTecnico-mac-x64.dmg";
  return "ComputoTecnico-linux-x86_64.AppImage";
}

async function ultima() {
  const r = await net.fetch("https://api.github.com/repos/" + REPO + "/releases/latest", { headers: { Accept: "application/vnd.github+json", "User-Agent": "ComputoTecnico" } });
  if (!r.ok) throw new Error("GitHub ha risposto " + r.status);
  const j = await r.json();
  const asset = (j.assets ?? []).find((a) => a.name === nomeFile());
  return { versione: String(j.tag_name).replace(/^v/, ""), note: j.body || "", url: asset?.browser_download_url, byte: asset?.size };
}

// avanzamento mostrato nella finestra del programma (barra in basso) e sull'icona nella barra delle applicazioni
function avvisa(finestra, dati) {
  if (finestra && !finestra.isDestroyed()) finestra.webContents.send("aggiornamento", dati);
}
const attendi = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function scarica(url, dest, byte, finestra, versione) {
  const r = await net.fetch(url);
  if (!r.ok || !r.body) throw new Error("download non riuscito (" + r.status + ")");
  const tmp = dest + ".part";
  const out = fs.createWriteStream(tmp);
  let n = 0;
  let ultimo = 0;
  const totale = byte || Number(r.headers.get("content-length")) || 0;
  avvisa(finestra, { fase: "scarico", versione, fatto: 0, totale });
  const reader = r.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((ok) => out.once("drain", ok));
      if (totale && finestra && !finestra.isDestroyed()) finestra.setProgressBar(n / totale);
      if (Date.now() - ultimo > 200) { ultimo = Date.now(); avvisa(finestra, { fase: "scarico", versione, fatto: n, totale }); }
    }
  } finally {
    await new Promise((ok) => out.end(ok));
    if (finestra && !finestra.isDestroyed()) finestra.setProgressBar(-1);
  }
  if (byte && n !== byte) { await fsp.rm(tmp, { force: true }); throw new Error("file scaricato incompleto"); }
  avvisa(finestra, { fase: "scarico", versione, fatto: n, totale: totale || n });
  await fsp.rename(tmp, dest);
  return dest;
}

async function installa(info, finestra, esci) {
  const file = nomeFile();
  if (process.platform === "win32") {
    const dest = path.join(app.getPath("temp"), file);
    await scarica(info.url, dest, info.byte, finestra, info.versione);
    avvisa(finestra, { fase: "installo", versione: info.versione });
    await attendi(2500);
    // l'installatore parte solo quando la finestra si è chiusa davvero (dopo l'eventuale conferma per le modifiche).
    // /S = silenzioso (mantiene la cartella di installazione), --force-run = riapre il programma alla fine
    esci(() => spawn(dest, ["/S", "--updated", "--force-run"], { detached: true, stdio: "ignore" }).unref());
    return;
  }
  if (process.platform === "linux" && process.env.APPIMAGE) {
    const att = process.env.APPIMAGE;
    const nuovo = att + ".nuovo";
    await scarica(info.url, nuovo, info.byte, finestra, info.versione);
    avvisa(finestra, { fase: "riavvio", versione: info.versione });
    await attendi(1500);
    await fsp.chmod(nuovo, 0o755);
    await fsp.rename(nuovo, att);
    esci(() => app.relaunch({ execPath: att }));
    return;
  }
  if (process.platform === "darwin") {
    const dest = path.join(app.getPath("downloads"), file);
    await scarica(info.url, dest, info.byte, finestra, info.versione);
    avvisa(finestra, { fase: "fine" });
    await shell.openPath(dest);
    await dialog.showMessageBox(finestra, {
      type: "info", buttons: ["Ho capito"], title: "Aggiornamento scaricato",
      message: "Si è aperta la finestra del nuovo ComputoTecnico " + info.versione,
      detail: "Chiudi ComputoTecnico, trascina la nuova icona nella cartella Applicazioni e scegli «Sostituisci». I tuoi computi, prezzari e impostazioni restano dove sono.",
    });
    return;
  }
  shell.openExternal(PAGINA);
}

/**
 * Controlla se c'è una versione nuova. manuale = scelto dal menu (avvisa anche se è tutto aggiornato).
 * esci(fn): chiude il programma passando dal controllo delle modifiche non salvate; fn parte a chiusura avvenuta.
 */
let inCorso = false;
async function controlla({ finestra, manuale = false, esci }) {
  if (inCorso || !app.isPackaged && !manuale) return;
  inCorso = true;
  try {
    const stato = await leggiStato();
    if (!manuale && stato.ultimo && Date.now() - stato.ultimo < GIORNO) return;
    let info;
    try { info = await ultima(); } catch (e) {
      if (manuale) dialog.showMessageBox(finestra, { type: "warning", title: "Aggiornamenti", message: "Non riesco a controllare gli aggiornamenti", detail: String(e.message || e) + "\nControlla la connessione a internet, oppure scarica l'ultima versione da studiotecnico.ai." });
      return;
    }
    await scriviStato({ ...stato, ultimo: Date.now() });
    const attuale = app.getVersion();
    if (!piuNuova(info.versione, attuale)) {
      if (manuale) dialog.showMessageBox(finestra, { type: "info", title: "Aggiornamenti", message: "Hai già l'ultima versione", detail: "ComputoTecnico " + attuale });
      return;
    }
    if (!manuale && stato.salta === info.versione) return;
    const note = info.note.replace(/\r/g, "").trim().slice(0, 600);
    const { response } = await dialog.showMessageBox(finestra, {
      type: "info", title: "Aggiornamento disponibile", defaultId: 0, cancelId: 1,
      buttons: ["Aggiorna ora", "Più tardi", "Salta questa versione", "Cosa cambia"],
      message: "È disponibile ComputoTecnico " + info.versione + " (hai la " + attuale + ")",
      detail: (process.platform === "darwin"
        ? "Il nuovo programma viene scaricato e aperto: poi lo trascini in Applicazioni."
        : "Il programma scarica la nuova versione, si chiude, si aggiorna e si riapre da solo. Salva prima il computo aperto.")
        + "\nI tuoi computi, prezzari e impostazioni non vengono toccati." + (note ? "\n\n" + note : ""),
    });
    if (response === 3) { shell.openExternal(PAGINA); return; }
    if (response === 2) { await scriviStato({ ...stato, ultimo: Date.now(), salta: info.versione }); return; }
    if (response !== 0) return;
    if (!info.url) { shell.openExternal(PAGINA); return; }
    try { await installa(info, finestra, esci); } catch (e) {
      avvisa(finestra, { fase: "fine" });
      const { response: r } = await dialog.showMessageBox(finestra, { type: "error", title: "Aggiornamento", buttons: ["Apri la pagina di download", "Chiudi"], message: "Aggiornamento non riuscito", detail: String(e.message || e) });
      if (r === 0) shell.openExternal(PAGINA);
    }
  } finally {
    inCorso = false;
  }
}

module.exports = { controlla, piuNuova };
