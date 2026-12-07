// Server MCP di ComputoTecnico (stdio). Lo avvia l'app dell'AI (Claude Desktop, Cursor, …) con:
//   command: <eseguibile di ComputoTecnico>, args: [questo file], env: { ELECTRON_RUN_AS_NODE: "1", CT_DATI: <cartella dati> }
// Inoltra le richieste a ComputoTecnico aperto sul computer, che lavora sul computo visibile a schermo.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const os = require("node:os");

const VERSIONI = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const dati = process.env.CT_DATI || path.join(process.platform === "win32" ? process.env.APPDATA : process.platform === "darwin" ? path.join(os.homedir(), "Library", "Application Support") : path.join(os.homedir(), ".config"), "ComputoTecnico");
const log = (...a) => process.stderr.write("[computotecnico] " + a.join(" ") + "\n");
const ISTRUZIONI = "ComputoTecnico DESKTOP: il programma installato sul computer dell'utente, che lavora sul computo aperto a schermo e sui file sul disco. Da non confondere con il connettore della versione online di ComputoTecnico (app.studiotecnico.ai), che lavora sui computi salvati nell'account: se l'utente parla del programma sul computer, del desktop, di file o cartelle sul disco o di un DWG sul computer, usa questi strumenti. Chiama prima leggi_computo: contiene lo stato del computo e le regole. Se nel programma non c'è un computo aperto usa elenca_computi e apri_computo, oppure crea_computo. Le modifiche appaiono subito nel programma e l'utente può annullarle (Ctrl+Z); il salvataggio lo fa l'utente.";

function app(corpo) {
  let conn;
  try { conn = JSON.parse(fs.readFileSync(path.join(dati, "mcp.json"), "utf8")); } catch { return Promise.reject(new Error("ComputoTecnico non è aperto: chiedi all'utente di avviarlo e di aprire il computo, poi riprova")); }
  return new Promise((ok, ko) => {
    const s = JSON.stringify(corpo);
    const req = http.request({ host: "127.0.0.1", port: conn.porta, path: "/rpc", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(s), "x-chiave": conn.chiave }, timeout: 70000 }, (res) => {
      let b = "";
      res.setEncoding("utf8");
      res.on("data", (d) => (b += d));
      res.on("end", () => { try { const r = JSON.parse(b); r.errore ? ko(new Error(r.errore)) : ok(r); } catch { ko(new Error("risposta non valida da ComputoTecnico")); } });
    });
    req.on("error", () => ko(new Error("ComputoTecnico non risponde: chiedi all'utente di aprirlo, poi riprova")));
    req.on("timeout", () => req.destroy(new Error("tempo scaduto")));
    req.end(s);
  });
}
function strumentiSalvati() {
  try { return JSON.parse(fs.readFileSync(path.join(dati, "mcp-strumenti.json"), "utf8")); } catch { return []; }
}

const scrivi = (m) => process.stdout.write(JSON.stringify(m) + "\n");
const risposta = (id, result) => scrivi({ jsonrpc: "2.0", id, result });
const errore = (id, code, message) => scrivi({ jsonrpc: "2.0", id, error: { code, message } });

async function gestisci(m) {
  const { id, method, params } = m;
  if (id === undefined) return; // notifiche (initialized, cancelled…)
  try {
    if (method === "initialize") {
      const v = VERSIONI.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONI[1];
      return risposta(id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: { name: "computotecnico-desktop", title: "ComputoTecnico desktop", version: "0.1.11" }, instructions: ISTRUZIONI });
    }
    if (method === "ping") return risposta(id, {});
    if (method === "tools/list") {
      let lista;
      try { lista = (await app({ metodo: "strumenti" })).strumenti; } catch { lista = null; }
      if (!lista?.length) lista = strumentiSalvati();
      if (!lista.length) lista = [{ name: "leggi_computo", description: "[ComputoTecnico desktop] Legge il computo aperto nel programma sul computer (il programma va avviato almeno una volta).", inputSchema: { type: "object", properties: {} } }];
      return risposta(id, { tools: lista });
    }
    if (method === "tools/call") {
      try {
        const r = await app({ metodo: "chiama", nome: params?.name, args: params?.arguments ?? {} });
        const x = r.risultato;
        // risultato con immagini (es. zone delle note sul disegno): testo + immagini PNG
        if (x && typeof x === "object" && typeof x.testo === "string") {
          const imm = (Array.isArray(x.immagini) ? x.immagini : []).filter((i) => typeof i?.dati === "string" && i.dati.length < 8e6).map((i) => ({ type: "image", data: i.dati, mimeType: i.mime || "image/png" }));
          return risposta(id, { content: [{ type: "text", text: x.testo }, ...imm] });
        }
        return risposta(id, { content: [{ type: "text", text: String(x ?? "ok") }] });
      } catch (e) {
        return risposta(id, { content: [{ type: "text", text: "Errore: " + (e?.message || e) }], isError: true });
      }
    }
    if (method === "resources/list") return risposta(id, { resources: [] });
    if (method === "prompts/list") return risposta(id, { prompts: [] });
    errore(id, -32601, "metodo non supportato: " + method);
  } catch (e) { errore(id, -32603, String(e?.message || e)); }
}

let buf = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const riga = buf.slice(0, i).trim();
    buf = buf.slice(i + 1);
    if (!riga) continue;
    let m;
    try { m = JSON.parse(riga); } catch { errore(null, -32700, "JSON non valido"); continue; }
    if (Array.isArray(m)) m.forEach(gestisci); else gestisci(m);
  }
});
process.stdin.on("end", () => process.exit(0));
log("pronto, dati in", dati);
