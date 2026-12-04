#!/usr/bin/env node
// ComputoTecnico da riga di comando: gli stessi strumenti che usa l'AI (assistente interno e MCP),
// sui file .computo.json, senza aprire il programma. Pensata per script e per altri agenti.
//
//   computotecnico elenca                         strumenti disponibili (nome e descrizione)
//   computotecnico schema <strumento>             parametri di uno strumento (JSON Schema)
//   computotecnico nuovo <file> --oggetto "…"     crea un computo vuoto
//   computotecnico <strumento> <file> [--param valore …] [--json '{…}'] [--prova]
//
// Il risultato va sull'uscita standard (JSON o testo, come lo restituisce lo strumento); i messaggi
// e gli errori sull'uscita degli errori. Codice di uscita: 0 riuscito, 1 errore dello strumento, 2 uso sbagliato.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { strumentiMcp } from "../app/src/strumenti.js";
import { strumentiDisegno } from "../app/src/strumentiDisegno.js";
import { fattoreIniziale } from "../app/src/misureDisegno.js";
import { CATEGORIE_PREDEFINITE } from "../app/src/calc.js";

const VERSIONE = typeof __VERSIONE__ !== "undefined" ? __VERSIONE__ : "sviluppo";

// ---------- argomenti ----------
function leggiArgomenti(argv) {
  const pos = [];
  const opz = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") { pos.push(...argv.slice(i + 1)); break; }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const k = eq > 0 ? a.slice(2, eq) : a.slice(2);
      let v = eq > 0 ? a.slice(eq + 1) : argv[i + 1] != null && !argv[i + 1].startsWith("--") ? argv[++i] : true;
      if (k in opz) opz[k] = [].concat(opz[k], v);
      else opz[k] = v;
    } else pos.push(a);
  }
  return { pos, opz };
}
// converte i valori testuali nei tipi chiesti dallo schema dello strumento
function converti(v, sch) {
  const tipo = Array.isArray(sch?.type) ? sch.type.find((t) => t !== "null") : sch?.type;
  if (v === "null" && Array.isArray(sch?.type) && sch.type.includes("null")) return null;
  if (Array.isArray(v) && tipo !== "array") v = v[v.length - 1];
  if (tipo === "array") {
    if (typeof v === "string" && /^\s*\[/.test(v)) return JSON.parse(v);
    return [].concat(v).map((x) => converti(x, sch.items));
  }
  if (tipo === "object") return typeof v === "string" ? JSON.parse(v) : v;
  if (tipo === "number" || tipo === "integer") {
    const n = Number(String(v).replace(",", "."));
    if (!Number.isFinite(n)) throw new Uso("valore numerico non valido: " + v);
    return n;
  }
  if (tipo === "boolean") return v === true || /^(true|si|sì|1)$/i.test(String(v));
  return v === true ? "" : String(v);
}
class Uso extends Error {}

// ---------- prezzari: le stesse cartelle del programma desktop ----------
function cartellaDati() {
  if (process.env.COMPUTOTECNICO_DATI) return process.env.COMPUTOTECNICO_DATI;
  const casa = os.homedir();
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(casa, "AppData", "Roaming"), "ComputoTecnico");
  if (process.platform === "darwin") return path.join(casa, "Library", "Application Support", "ComputoTecnico");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(casa, ".config"), "ComputoTecnico");
}
const leggiJson = (f) => {
  const b = fs.readFileSync(f);
  return JSON.parse((b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b).toString("utf8"));
};
function prezzariDisponibili(dir) {
  const elenco = [];
  const file = {};
  const da = (sotto, est) => {
    let l = [];
    try { l = leggiJson(path.join(dir, sotto, "elenco.json")); } catch {}
    for (const x of Array.isArray(l) ? l : []) {
      const f = path.join(dir, sotto, String(x.id).replace(sotto === "regionali" ? /[^a-z0-9._-]+/gi : /[^a-z0-9-]/gi, sotto === "regionali" ? "_" : "") + est);
      if (!x?.id || !fs.existsSync(f) || file[x.id]) continue;
      file[x.id] = f;
      elenco.push({ id: x.id, nome: x.nome || x.id });
    }
  };
  da("prezzari", ".json");
  da("regionali", ".json.gz");
  // in più: qualunque file .json/.json.gz con un prezzario dentro la cartella indicata con --prezzari
  try {
    for (const n of fs.readdirSync(dir)) {
      const m = n.match(/^(.+?)\.json(\.gz)?$/);
      if (!m || m[1] === "elenco" || file[m[1]]) continue;
      file[m[1]] = path.join(dir, n);
      elenco.push({ id: m[1], nome: m[1] });
    }
  } catch {}
  return { elenco, sorgente: async (id) => {
    if (!file[id]) throw new Error("prezzario " + id + " non trovato in " + dir);
    const d = leggiJson(file[id]);
    if (!Array.isArray(d?.voci)) throw new Error("il file " + file[id] + " non è un prezzario di ComputoTecnico");
    return d;
  } };
}

// ---------- lettore DWG/DXF (lo stesso WebAssembly del programma), caricato solo se serve ----------
let lettore = null;
async function leggiDisegnoDaFile(percorso) {
  if (!lettore) {
    const qui = path.dirname(fileURLToPath(import.meta.url));
    const candidati = [path.join(qui, "ctdwg_bg.wasm"), path.join(qui, "..", "app", "vendor", "ctdwg", "ctdwg_bg.wasm")];
    const wasm = candidati.find((f) => fs.existsSync(f));
    if (!wasm) throw new Error("lettore DWG non trovato (ctdwg_bg.wasm)");
    globalThis.ctdwgAvanzamento ??= () => {};
    const mod = await import("../app/vendor/ctdwg/ctdwg.js");
    await mod.default({ module_or_path: fs.readFileSync(wasm) });
    lettore = mod;
  }
  const nome = path.basename(percorso);
  const testo = lettore.leggi(new Uint8Array(fs.readFileSync(percorso)), nome);
  return JSON.parse(testo);
}

// ---------- computo su file ----------
function caricaComputo(file) {
  if (!fs.existsSync(file)) throw new Uso("file inesistente: " + file + " (per crearne uno: computotecnico nuovo " + file + " --oggetto \"…\")");
  let x;
  try { x = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { throw new Uso("il file " + file + " non è un computo .computo.json valido: " + e.message); }
  if (!x || !Array.isArray(x.voci)) throw new Uso("il file " + file + " non è un computo di ComputoTecnico (manca l'elenco delle voci)");
  const { _disegni_dati: modelli = {}, ...c } = x;
  return { c, modelli };
}
function scriviComputo(file, c, modelli) {
  const usati = Object.fromEntries((c.disegni ?? []).filter((d) => modelli[d.id]).map((d) => [d.id, modelli[d.id]]));
  const tmp = file + ".tmp-" + process.pid;
  fs.writeFileSync(tmp, JSON.stringify({ ...c, _disegni_dati: usati }));
  fs.renameSync(tmp, file);
}
const VUOTO = (a) => ({
  tipo: "estimativo", titolo_lavori: "LAVORI A MISURA",
  intestazione: { oggetto: String(a.oggetto || "Nuovo computo").slice(0, 300), data: new Date().toLocaleDateString("it-IT"), ...(a.committente ? { committente: String(a.committente) } : {}), ...(a.comune ? { comune: String(a.comune) } : {}) },
  imprese: [], voci: [], ordine_capitoli: [...CATEGORIE_PREDEFINITE], supercategorie: [], sottocategorie: [], fogli_excel: "categoria",
});

// ---------- strumenti ----------
function costruisci(stato, opz) {
  const dir = typeof opz.prezzari === "string" ? opz.prezzari : cartellaDati();
  const pz = prezzariDisponibili(dir);
  const getC = () => stato.c;
  const setC = (f) => { stato.c = typeof f === "function" ? f(stato.c) : f; stato.cambiato = true; };
  const avviso = (m) => { if (!opz.zitto) process.stderr.write("· " + m + "\n"); };
  const apri = async (percorso, sostituisci) => {
    const p = path.resolve(stato.base, percorso);
    if (fs.statSync(p).isDirectory()) {
      return { cartella: p, disegni: fs.readdirSync(p).filter((n) => /\.(dwg|dxf)$/i.test(n)).map((n) => path.join(p, n)) };
    }
    const m = await leggiDisegnoDaFile(p);
    const ds = stato.c.disegni ?? [];
    const ids = ds.map((d) => +String(d.id).replace(/\D/g, "") || 0);
    const id = sostituisci ?? "d" + (Math.max(0, ...ids) + 1);
    const vecchio = ds.find((d) => d.id === id);
    const voce = { ...(vecchio ?? {}), id, nome: path.basename(p), caricato: new Date().toISOString(), unita: m.unita };
    if (!vecchio?.f) voce.f = fattoreIniziale(m);
    stato.modelli[id] = m;
    setC((x) => ({ ...x, disegni: (x.disegni ?? []).some((d) => d.id === id) ? (x.disegni ?? []).map((d) => (d.id === id ? voce : d)) : [...(x.disegni ?? []), voce] }));
    if (sostituisci) avviso("nota: con la CLI le misure collegate non vengono ricalcolate; riapri il computo nel programma per aggiornarle");
    return { id };
  };
  return [
    ...strumentiMcp({ getC, setC, avviso, sorgente: pz.sorgente, prezzari: pz.elenco, voceAttiva: () => null }),
    ...strumentiDisegno({ getC, setC, avviso, getModelli: () => stato.modelli, apri }),
  ];
}

const AIUTO = `ComputoTecnico ${VERSIONE} — riga di comando

Uso:
  computotecnico elenca [--json]                  strumenti disponibili
  computotecnico schema <strumento>               parametri di uno strumento (JSON Schema)
  computotecnico nuovo <file.computo.json> --oggetto "…" [--committente "…"] [--comune "…"]
  computotecnico <strumento> <file.computo.json> [--parametro valore …] [--json '{…}'] [--prova]
  computotecnico prezzari                         prezzari trovati sul computer

Esempi:
  computotecnico leggi_computo villa.computo.json
  computotecnico cerca_prezzario villa.computo.json --testo "massetto sabbia cemento"
  computotecnico aggiungi_voce villa.computo.json --cat "OPERE DA PITTORE" --descrizione "Tinteggiatura" --um m² --prezzo 6,5
  computotecnico apri_disegno villa.computo.json --percorso pianta.dwg
  computotecnico leggi_note_disegno villa.computo.json

Opzioni:
  --json '{…}'       parametri come oggetto JSON (si combinano con quelli singoli)
  --prova            esegue senza salvare le modifiche nel file
  --prezzari <dir>   cartella con i prezzari: ogni file <id>.json o <id>.json.gz
                     (predefiniti: quelli importati nel programma desktop su questo computer;
                     la cartella dati del programma si cambia con COMPUTOTECNICO_DATI)
  --zitto            niente messaggi sull'uscita degli errori

Le modifiche si salvano nel file solo se lo strumento riesce. Le misure prese da un disegno
restano collegate come nel programma; i disegni aperti si salvano dentro il computo.`;

async function main() {
  const { pos, opz } = leggiArgomenti(process.argv.slice(2));
  const cmd = pos[0];
  if (cmd === "versione" || opz.version || opz.versione) { console.log(VERSIONE); return 0; }
  if (!cmd || cmd === "aiuto" || cmd === "help" || opz.help || opz.aiuto) { console.log(AIUTO); return 0; }

  const stato = { c: null, modelli: {}, cambiato: false, base: process.cwd() };
  const tools = costruisci(stato, opz);

  if (cmd === "elenca") {
    const l = tools.map((t) => ({ nome: t.name, descrizione: t.description, parametri: Object.keys(t.inputSchema?.properties ?? {}), obbligatori: t.inputSchema?.required ?? [] }));
    if (opz.json) console.log(JSON.stringify(l, null, 1));
    else for (const t of l) console.log(t.nome.padEnd(28) + " " + t.descrizione.split(/(?<=\.)\s/)[0].slice(0, 110));
    return 0;
  }
  if (cmd === "schema") {
    const t = tools.find((x) => x.name === pos[1]);
    if (!t) throw new Uso("strumento sconosciuto: " + (pos[1] ?? "(manca il nome)") + ". Vedi: computotecnico elenca");
    console.log(JSON.stringify({ name: t.name, description: t.description, inputSchema: t.inputSchema }, null, 1));
    return 0;
  }
  if (cmd === "prezzari") {
    const dir = typeof opz.prezzari === "string" ? opz.prezzari : cartellaDati();
    console.log(JSON.stringify({ cartella: dir, prezzari: prezzariDisponibili(dir).elenco }, null, 1));
    return 0;
  }
  if (cmd === "nuovo") {
    const file = pos[1];
    if (!file) throw new Uso("manca il nome del file: computotecnico nuovo <file.computo.json> --oggetto \"…\"");
    if (fs.existsSync(file) && !opz.sovrascrivi) throw new Uso("il file " + file + " esiste già (usa --sovrascrivi per rimpiazzarlo)");
    const c = VUOTO(opz);
    if (!opz.prova) scriviComputo(file, c, {});
    console.log(JSON.stringify({ creato: file, oggetto: c.intestazione.oggetto }));
    return 0;
  }

  const t = tools.find((x) => x.name === cmd);
  if (!t) throw new Uso("comando o strumento sconosciuto: " + cmd + ". Vedi: computotecnico elenca");
  const file = pos[1];
  if (!file) throw new Uso("manca il file del computo: computotecnico " + cmd + " <file.computo.json> …");
  Object.assign(stato, caricaComputo(file));

  // parametri: --json '{…}' più quelli singoli, convertiti secondo lo schema
  const props = t.inputSchema?.properties ?? {};
  let args = {};
  if (typeof opz.json === "string") {
    try { args = JSON.parse(opz.json); } catch (e) { throw new Uso("--json non è JSON valido: " + e.message); }
  } else if (opz.json === true && !process.stdin.isTTY) {
    args = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  }
  const RISERVATE = new Set(["json", "prova", "prezzari", "zitto"]);
  for (const [k, v] of Object.entries(opz)) {
    if (RISERVATE.has(k)) continue;
    if (!(k in props)) throw new Uso("parametro sconosciuto per " + cmd + ": --" + k + (Object.keys(props).length ? " (parametri: " + Object.keys(props).join(", ") + ")" : " (non ha parametri)"));
    args[k] = converti(v, props[k]);
  }
  const manca = (t.inputSchema?.required ?? []).filter((k) => args[k] == null);
  if (manca.length) throw new Uso("mancano i parametri obbligatori: " + manca.map((k) => "--" + k).join(", ") + ". Vedi: computotecnico schema " + cmd);

  const r = await t.execute(args);
  const out = typeof r === "string" ? r : JSON.stringify(r);
  if (stato.cambiato && !opz.prova) scriviComputo(file, stato.c, stato.modelli);
  else if (stato.cambiato && !opz.zitto) process.stderr.write("· prova: modifiche non salvate\n");
  process.stdout.write(out + (out.endsWith("\n") ? "" : "\n"));
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => {
  process.stderr.write("errore: " + (e?.message || e) + "\n");
  process.exitCode = e instanceof Uso ? 2 : 1;
});
