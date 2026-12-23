// ComputoTecnico desktop: finestra dell'app, file sul disco, archivio prezzari e ponte MCP per le AI esterne.
const { app, BrowserWindow, ipcMain, dialog, protocol, net, shell, Menu, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const http = require("node:http");
const crypto = require("node:crypto");
const { pathToFileURL } = require("node:url");
const aggiornamenti = require("./aggiornamenti.cjs");
const account = require("./account.cjs");

const NOME = "ComputoTecnico";
app.setName(NOME);
const DIST = path.join(__dirname, "..", "dist");
const DATI = () => app.getPath("userData");
const DIR_PREZZARI = () => path.join(DATI(), "prezzari");
const FILE_MCP = () => path.join(DATI(), "mcp.json");
const FILE_STRUMENTI = () => path.join(DATI(), "mcp-strumenti.json");

if (!app.requestSingleInstanceLock()) app.quit();

// le pagine dell'app arrivano da app://computotecnico/…: così funzionano worker, WebAssembly e fetch relativi
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);

let finestra = null;
let separata = null; // finestra separata di disegno e prezzario
// dove aprire la finestra separata: sullo schermo che non ospita la finestra principale, altrimenti accanto
function posizioneSeparata() {
  const schermi = screen.getAllDisplays();
  const qui = finestra ? screen.getDisplayMatching(finestra.getBounds()) : screen.getPrimaryDisplay();
  const altro = schermi.find((d) => d.id !== qui.id);
  const a = (altro ?? qui).workArea;
  if (altro) return { x: a.x, y: a.y, width: a.width, height: a.height };
  const width = Math.round(a.width * 0.7), height = Math.round(a.height * 0.85);
  return { x: a.x + a.width - width, y: a.y + Math.round((a.height - height) / 2), width, height };
}
function creaFinestra() {
  finestra = new BrowserWindow({
    width: 1440, height: 900, minWidth: 760, minHeight: 520, title: NOME, backgroundColor: "#EEF1F4", show: false,
    webPreferences: { preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, spellcheck: false },
  });
  finestra.once("ready-to-show", () => finestra.show());
  finestra.loadURL("app://computotecnico/index.html");
  // link esterni nel browser di sistema
  // la finestra separata di disegno e prezzario (app/src/finestraStaccata.jsx) si apre, se c'è, su un altro schermo
  finestra.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === "ct-disegno" && (url === "about:blank" || url === "")) {
      return { action: "allow", overrideBrowserWindowOptions: { ...posizioneSeparata(), minWidth: 640, minHeight: 480, title: NOME, backgroundColor: "#EEF1F4", autoHideMenuBar: true } };
    }
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  finestra.webContents.on("did-create-window", (w, { frameName }) => {
    if (frameName !== "ct-disegno") return;
    separata = w;
    if (screen.getAllDisplays().length > 1) w.maximize();
    w.setMenuBarVisibility(false);
    w.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
    w.webContents.on("will-navigate", (e, url) => { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); });
    w.on("closed", () => { if (separata === w) separata = null; });
  });
  finestra.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  finestra.on("closed", () => { finestra = null; if (separata && !separata.isDestroyed()) separata.close(); });
  // chiusura: se il computo aperto ha modifiche non salvate chiede conferma
  let confermata = false;
  finestra.on("close", (e) => {
    if (confermata) return;
    e.preventDefault();
    finestra.webContents.executeJavaScript("!!window.__ctDaSalvare", true).catch(() => false).then(async (daSalvare) => {
      if (daSalvare) {
        const { response } = await dialog.showMessageBox(finestra, { type: "warning", buttons: ["Esci senza salvare", "Annulla"], defaultId: 1, cancelId: 1, title: NOME, message: "Il computo aperto ha modifiche non salvate", detail: "Se esci adesso le modifiche vanno perse. Premi Annulla e salva il computo." });
        if (response !== 0) {
          // chiusura annullata: se era per un aggiornamento, la barra lo dice (si riprova con Verifica aggiornamenti)
          if (esciDopo) finestra.webContents.send("aggiornamento", { fase: "annullato" });
          esciDopo = null; return;
        }
      }
      confermata = true;
      const dopo = esciDopo; esciDopo = null;
      dopo?.();
      finestra.close();
    });
  });
}
// azione da fare quando la finestra si è chiusa davvero (es. avviare l'installatore dell'aggiornamento)
let esciDopo = null;
const esciPer = (fn) => { esciDopo = fn; if (finestra) finestra.close(); else { fn?.(); app.quit(); } };
const controllaAggiornamenti = (manuale) => aggiornamenti.controlla({ finestra, manuale, esci: (fn) => esciPer(fn) });

app.on("second-instance", () => { if (finestra) { if (finestra.isMinimized()) finestra.restore(); finestra.focus(); } });
app.on("window-all-closed", () => app.quit());

app.whenReady().then(async () => {
  protocol.handle("app", (req) => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, "") || "index.html";
    const f = path.normalize(path.join(DIST, rel));
    if (!f.startsWith(DIST)) return new Response("vietato", { status: 403 });
    return net.fetch(pathToFileURL(f).toString());
  });
  Menu.setApplicationMenu(menu());
  await fsp.mkdir(DIR_PREZZARI(), { recursive: true });
  await avviaServerMcp();
  migraConfigClaude();
  creaFinestra();
  // controllo degli aggiornamenti qualche secondo dopo l'avvio, al massimo una volta al giorno
  setTimeout(() => controllaAggiornamenti(false), 8000);
});

function menu() {
  const mac = process.platform === "darwin";
  return Menu.buildFromTemplate([
    ...(mac ? [{ label: NOME, submenu: [{ role: "about", label: "Informazioni su " + NOME }, { label: "Verifica aggiornamenti…", click: () => controllaAggiornamenti(true) }, { type: "separator" }, { role: "hide", label: "Nascondi" }, { role: "hideOthers", label: "Nascondi altre" }, { type: "separator" }, { role: "quit", label: "Esci" }] }] : []),
    { label: "File", submenu: [mac ? { role: "close", label: "Chiudi finestra" } : { role: "quit", label: "Esci" }] },
    { label: "Modifica", submenu: [{ role: "undo", label: "Annulla" }, { role: "redo", label: "Ripeti" }, { type: "separator" }, { role: "cut", label: "Taglia" }, { role: "copy", label: "Copia" }, { role: "paste", label: "Incolla" }, { role: "selectAll", label: "Seleziona tutto" }] },
    { label: "Vista", submenu: [{ role: "resetZoom", label: "Dimensione reale" }, { role: "zoomIn", label: "Ingrandisci" }, { role: "zoomOut", label: "Riduci" }, { type: "separator" }, { role: "togglefullscreen", label: "Schermo intero" }, { role: "toggleDevTools", label: "Strumenti per sviluppatori" }] },
    { label: "Aiuto", submenu: [
      { label: "Verifica aggiornamenti…", click: () => controllaAggiornamenti(true) },
      { type: "separator" },
      { label: "Guida di ComputoTecnico", accelerator: "F1", click: (_, w) => (w ?? BrowserWindow.getFocusedWindow())?.webContents.executeJavaScript('window.dispatchEvent(new Event("st-apri-guida"))').catch(() => {}) },
      { label: "Segnala un problema", click: () => shell.openExternal("https://github.com/StudioTecnicoAi/ComputoTecnico/issues") },
      { label: "Apri la cartella dei dati", click: () => shell.openPath(DATI()) },
    ] },
  ]);
}

// ---------- file dei computi ----------
const filtriComputo = [{ name: "Computo", extensions: ["json"] }];
ipcMain.handle("salva-computo", async (_e, { nome, testo, percorso }) => {
  let p = percorso;
  if (!p) {
    const r = await dialog.showSaveDialog(finestra, { title: "Salva il computo", defaultPath: path.join(app.getPath("documents"), nome || "computo.computo.json"), filters: filtriComputo });
    if (r.canceled || !r.filePath) return { ok: false };
    p = r.filePath;
  }
  const tmp = p + ".tmp";
  await fsp.writeFile(tmp, testo, "utf8");
  await fsp.rename(tmp, p);
  app.addRecentDocument(p);
  return { ok: true, percorso: p, nome: path.basename(p) };
});
ipcMain.handle("apri-computo", async () => {
  const r = await dialog.showOpenDialog(finestra, { title: "Apri un computo", properties: ["openFile"], filters: [{ name: "Computo o Excel", extensions: ["json", "xlsx", "xlsm"] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  const p = r.filePaths[0];
  const dati = await fsp.readFile(p);
  app.addRecentDocument(p);
  return { ok: true, percorso: p, nome: path.basename(p), dati: dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength) };
});
ipcMain.handle("salva-copia", async (_e, nome, dati) => {
  const est = path.extname(nome).slice(1) || "*";
  const r = await dialog.showSaveDialog(finestra, { title: "Salva", defaultPath: path.join(app.getPath("documents"), nome), filters: [{ name: est.toUpperCase(), extensions: [est] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  await fsp.writeFile(r.filePath, Buffer.from(dati));
  shell.showItemInFolder(r.filePath);
  return { ok: true, percorso: r.filePath };
});

// ---------- «I miei computi»: i file aperti o salvati di recente (cartella dati dell'utente) ----------
const fileComputi = () => path.join(DATI(), "computi.json");
const leggiComputi = async () => { try { return JSON.parse(await fsp.readFile(fileComputi(), "utf8")); } catch { return []; } };
const scriviComputi = async (l) => { await fsp.mkdir(DATI(), { recursive: true }); await fsp.writeFile(fileComputi(), JSON.stringify(l.slice(0, 200))); };
// si aprono, copiano o cestinano solo i file che sono nell'elenco (mai percorsi arbitrari chiesti dalla pagina)
const nellElenco = async (p) => (await leggiComputi()).some((x) => x.percorso === p);
ipcMain.handle("computi-elenco", async () => {
  const l = await leggiComputi();
  return Promise.all(l.map(async (x) => {
    try { const st = await fsp.stat(x.percorso); return { ...x, esiste: true, modificato: st.mtime.toISOString() }; }
    catch { return { ...x, esiste: false }; }
  }));
});
ipcMain.handle("computi-registra", async (_e, info) => {
  const p = String(info?.percorso || "");
  if (!path.isAbsolute(p) || !/\.json$/i.test(p)) return false;
  const l = (await leggiComputi()).filter((x) => x.percorso !== p);
  l.unshift({
    percorso: p, nome: path.basename(p), oggetto: String(info.oggetto || "").slice(0, 300), committente: String(info.committente || "").slice(0, 200), codice_pratica: String(info.codice_pratica || "").slice(0, 100),
    totale: Number(info.totale) || 0, voci: Number(info.voci) || 0, aperto: new Date().toISOString(),
  });
  await scriviComputi(l);
  return true;
});
ipcMain.handle("computi-leggi", async (_e, p) => {
  if (!(await nellElenco(p))) throw new Error("file non nell'elenco");
  const dati = await fsp.readFile(p);
  return { nome: path.basename(p), dati: dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength) };
});
// disegni aperti su richiesta dell'AI collegata (strumento apri_disegno): solo file .dwg/.dxf indicati con il
// percorso completo; se il percorso è una cartella restituisce l'elenco dei disegni che contiene
ipcMain.handle("disegno-leggi", async (_e, p) => {
  p = String(p ?? "").trim().replace(/^["']|["']$/g, "");
  if (p.startsWith("~")) p = path.join(app.getPath("home"), p.slice(1));
  if (!path.isAbsolute(p)) throw new Error("serve il percorso completo del file (es. C:\\Progetti\\pianta.dwg)");
  const st = await fsp.stat(p).catch(() => null);
  if (!st) throw new Error("file o cartella non trovati: " + p);
  if (st.isDirectory()) {
    const voci = await fsp.readdir(p, { withFileTypes: true });
    return { cartella: p, disegni: voci.filter((v) => v.isFile() && /\.(dwg|dxf)$/i.test(v.name)).map((v) => path.join(p, v.name)).slice(0, 200) };
  }
  if (!/\.(dwg|dxf)$/i.test(p)) throw new Error("si possono aprire solo file .dwg o .dxf");
  if (st.size > 150 * 1024 * 1024) throw new Error("il file supera 150 MB");
  const dati = await fsp.readFile(p);
  return { nome: path.basename(p), dati: dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength) };
});
ipcMain.handle("computi-togli", async (_e, p) => { await scriviComputi((await leggiComputi()).filter((x) => x.percorso !== p)); return true; });
ipcMain.handle("computi-cestina", async (_e, p) => {
  if (!(await nellElenco(p))) throw new Error("file non nell'elenco");
  const esiste = await fsp.access(p).then(() => true, () => false);
  if (esiste) await shell.trashItem(p); // nel cestino, non cancellato: si può recuperare
  await scriviComputi((await leggiComputi()).filter((x) => x.percorso !== p));
  return true;
});

// ---------- archivio dei prezzari (cartella dati dell'utente) ----------
const fileIndice = () => path.join(DIR_PREZZARI(), "elenco.json");
const leggiIndice = async () => { try { return JSON.parse(await fsp.readFile(fileIndice(), "utf8")); } catch { return []; } };
const idSicuro = (id) => String(id).replace(/[^a-z0-9-]/gi, "").slice(0, 60);
ipcMain.handle("prezzari-elenco", () => leggiIndice());
ipcMain.handle("prezzari-leggi", async (_e, id) => JSON.parse(await fsp.readFile(path.join(DIR_PREZZARI(), idSicuro(id) + ".json"), "utf8")));
ipcMain.handle("prezzari-salva", async (e, d) => {
  const id = idSicuro(d.id);
  if (!id || !Array.isArray(d.voci)) throw new Error("prezzario non valido");
  await fsp.writeFile(path.join(DIR_PREZZARI(), id + ".json"), JSON.stringify({ ...d, id }));
  const ind = (await leggiIndice()).filter((x) => x.id !== id);
  ind.push({ id, nome: d.nome || id, voci: d.voci.length, importato: new Date().toISOString() });
  await fsp.writeFile(fileIndice(), JSON.stringify(ind, null, 1));
  e.sender.send("prezzari-cambio");
  return { ok: true, id };
});
ipcMain.handle("prezzari-elimina", async (e, id) => {
  id = idSicuro(id);
  await fsp.rm(path.join(DIR_PREZZARI(), id + ".json"), { force: true });
  await fsp.writeFile(fileIndice(), JSON.stringify((await leggiIndice()).filter((x) => x.id !== id), null, 1));
  e.sender.send("prezzari-cambio");
  return { ok: true };
});

// ---------- MCP: server locale (solo 127.0.0.1, con chiave) a cui si collega desktop/mcp.cjs ----------
let strumenti = [];
let ultimaChiamata = null;
const inAttesa = new Map();
ipcMain.on("mcp-registra", async (_e, lista) => {
  strumenti = Array.isArray(lista) ? lista : [];
  try { await fsp.writeFile(FILE_STRUMENTI(), JSON.stringify(strumenti)); } catch {}
});
ipcMain.on("mcp-risposta", (_e, { id, ok, risultato, errore }) => {
  const p = inAttesa.get(id);
  if (!p) return;
  inAttesa.delete(id);
  clearTimeout(p.t);
  ok ? p.ok(risultato) : p.ko(new Error(errore || "errore"));
});
function chiamaApp(nome, args) {
  if (!finestra) return Promise.reject(new Error("ComputoTecnico è aperto ma senza finestra"));
  const id = crypto.randomUUID();
  return new Promise((ok, ko) => {
    const t = setTimeout(() => { inAttesa.delete(id); ko(new Error("ComputoTecnico non ha risposto entro 60 secondi")); }, 60000);
    inAttesa.set(id, { ok, ko, t });
    finestra.webContents.send("mcp-chiamata", { id, nome, args });
  });
}
async function avviaServerMcp() {
  const chiave = crypto.randomBytes(24).toString("hex");
  const srv = http.createServer((req, res) => {
    const fine = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method !== "POST" || req.url !== "/rpc" || req.headers["x-chiave"] !== chiave) return fine(403, { errore: "non autorizzato" });
    let body = "";
    req.on("data", (d) => { body += d; if (body.length > 5e6) req.destroy(); });
    req.on("end", async () => {
      try {
        const m = JSON.parse(body);
        if (m.metodo === "strumenti") return fine(200, { strumenti });
        if (m.metodo === "chiama") {
          ultimaChiamata = { nome: m.nome, quando: new Date().toISOString() };
          finestra?.webContents.send("mcp-attivita", ultimaChiamata);
          return fine(200, { risultato: await chiamaApp(m.nome, m.args) });
        }
        fine(400, { errore: "metodo sconosciuto" });
      } catch (e) { fine(200, { errore: String(e?.message || e) }); }
    });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  await fsp.writeFile(FILE_MCP(), JSON.stringify({ porta: srv.address().port, chiave, pid: process.pid }), { mode: 0o600 });
  app.on("will-quit", () => { try { fs.rmSync(FILE_MCP(), { force: true }); } catch {} });
}

// come avviare il ponte MCP: lo stesso eseguibile in modalità Node, con lo script fuori dall'archivio asar
function comandoMcp() {
  const script = path.join(__dirname, "mcp.cjs").replace(/app\.asar([\\/])/, "app.asar.unpacked$1");
  return { command: process.execPath, args: [script], env: { ELECTRON_RUN_AS_NODE: "1", CT_DATI: DATI() } };
}
// File di configurazione di Claude Desktop. Su Windows la versione di Claude installata come pacchetto (MSIX,
// l'installatore attuale) legge %LOCALAPPDATA%\Claude-Data\claude_…, oppure una copia «virtualizzata» in
// %LOCALAPPDATA%\Packages\Claude_…\LocalCache\Roaming\Claude:
// se esiste, è quella che conta, e scrivere solo in %APPDATA%\Claude non basta. Si scrive in tutte quelle presenti.
function configClaudeTutti() {
  const nome = path.join("Claude", "claude_desktop_config.json");
  if (process.platform !== "win32") {
    const base = process.platform === "darwin" ? path.join(app.getPath("home"), "Library", "Application Support") : app.getPath("appData");
    return [path.join(base, nome)];
  }
  const l = [];
  // versione più recente: %LOCALAPPDATA%\Claude-Data\claude_<id pacchetto>\claude_desktop_config.json
  const dati = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Claude-Data");
  try {
    for (const d of fs.readdirSync(dati)) {
      if (/claude/i.test(d) && fs.statSync(path.join(dati, d)).isDirectory()) l.push(path.join(dati, d, "claude_desktop_config.json"));
    }
  } catch {}
  const pacchetti = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Packages");
  try {
    for (const d of fs.readdirSync(pacchetti)) {
      if (!/claude/i.test(d)) continue;
      const roaming = path.join(pacchetti, d, "LocalCache", "Roaming");
      if (fs.existsSync(path.join(roaming, "Claude"))) l.push(path.join(roaming, nome));
    }
  } catch {}
  if (process.env.APPDATA) l.push(path.join(process.env.APPDATA, nome));
  return l;
}
ipcMain.handle("mcp-info", () => {
  const tutti = configClaudeTutti();
  const cfg = tutti[0];
  let configurato = false;
  try { configurato = !!JSON.parse(fs.readFileSync(cfg, "utf8")).mcpServers?.[CHIAVE_MCP]; } catch {}
  return { server: comandoMcp(), configClaude: cfg, claudeInstallato: tutti.some((f) => fs.existsSync(path.dirname(f))), configurato, ultimaChiamata, piattaforma: process.platform, versione: app.getVersion() };
});
// nome con cui ComputoTecnico compare tra i connettori di Claude Desktop: «desktop» lo distingue dal
// connettore della versione online (app.studiotecnico.ai), che si chiama anch'esso ComputoTecnico
const CHIAVE_MCP = "computotecnico-desktop";
// le versioni fino alla 0.1.2 usavano la chiave «computotecnico»: la rinomina se la trova (all'avvio)
async function migraConfigClaude() {
  for (const cfg of configClaudeTutti()) await migraUno(cfg);
}
async function migraUno(cfg) {
  try {
    const t = await fsp.readFile(cfg, "utf8");
    const dati = JSON.parse(t);
    const vecchio = dati.mcpServers?.computotecnico;
    if (!vecchio || dati.mcpServers[CHIAVE_MCP]) return;
    await fsp.writeFile(cfg + ".prima-di-computotecnico.bak", t);
    const { computotecnico: _, ...altri } = dati.mcpServers;
    dati.mcpServers = { ...altri, [CHIAVE_MCP]: comandoMcp() };
    await fsp.writeFile(cfg, JSON.stringify(dati, null, 2));
  } catch {}
}
ipcMain.handle("mcp-configura-claude", async () => {
  const tutti = configClaudeTutti();
  for (const cfg of tutti) await configuraUno(cfg);
  return { ok: true, file: tutti[0], files: tutti };
});
async function configuraUno(cfg) {
  await fsp.mkdir(path.dirname(cfg), { recursive: true });
  let dati = {};
  try {
    const t = await fsp.readFile(cfg, "utf8");
    dati = JSON.parse(t);
    await fsp.writeFile(cfg + ".prima-di-computotecnico.bak", t);
  } catch (e) { if (e.code !== "ENOENT") throw new Error("il file di configurazione di Claude non è leggibile: " + e.message); }
  const { computotecnico: _, ...altri } = dati.mcpServers ?? {};
  dati.mcpServers = { ...altri, [CHIAVE_MCP]: comandoMcp() };
  await fsp.writeFile(cfg, JSON.stringify(dati, null, 2));
}
// account di app.studiotecnico.ai (facoltativo): gli errori tornano all'interfaccia con un codice
const conCodice = (fn) => async (...a) => { try { return { ok: true, dati: await fn(...a) }; } catch (e) { return { ok: false, errore: String(e.message || e), codice: e.codice ?? null, aggiornato: e.aggiornato, studio: !!e.studio }; } };
// pulsante «Verifica aggiornamenti» nella pagina iniziale (lo stesso controllo del menu Aiuto)
ipcMain.handle("aggiornamenti-verifica", () => controllaAggiornamenti(true));
ipcMain.handle("versione", () => app.getVersion());
ipcMain.handle("account-stato", conCodice(() => account.statoAccount()));
ipcMain.handle("account-accedi", conCodice(async () => { await account.accedi(); if (finestra) { if (finestra.isMinimized()) finestra.restore(); finestra.focus(); } return true; }));
ipcMain.handle("account-esci", conCodice(() => account.esci()));
ipcMain.handle("account-richiesta", conCodice((_e, metodo, percorso, corpo) => account.richiesta(String(metodo), String(percorso), corpo)));
ipcMain.handle("account-disegno", conCodice((_e, id) => account.disegno(String(id))));
ipcMain.handle("account-regionali", conCodice(() => account.elencoRegionali()));
ipcMain.handle("account-regionale", conCodice((_e, id) => account.regionale(String(id))));
ipcMain.handle("account-carica-disegno", conCodice((_e, modello) => account.caricaDisegno(modello)));
ipcMain.handle("apri-cartella", (_e, p) => shell.showItemInFolder(p));
