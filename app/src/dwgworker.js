// Worker: legge DWG/DXF e restituisce il modello compatto del visualizzatore.
// Lettore principale: acadrust (Rust → WebAssembly, dwg/), che produce direttamente il modello.
// Riserva: libredwg + converti.js, usata solo se acadrust non apre il file.
import initRs, { leggi } from "../vendor/ctdwg/ctdwg.js";
import { LibreDwg, Dwg_File_Type } from "@mlightcad/libredwg-web";
import { converti } from "./converti.js";

const BASE = new URL("./", self.location.href).href;
let rs = null;
let lib = null;
let idCorrente = null;
let ultimo = -1;

// avanzamento della lettura da acadrust, in millesimi
self.ctdwgAvanzamento = (v) => {
  const pct = Math.min(100, Math.floor(v / 10));
  if (pct === ultimo) return;
  ultimo = pct;
  self.postMessage(pct >= 100 ? { id: idCorrente, stato: "preparo" } : { id: idCorrente, stato: "leggo", pct });
};

function conLibreDwg(nome, dati) {
  const tipo = /\.dxf$/i.test(nome) ? Dwg_File_Type.DXF : Dwg_File_Type.DWG;
  const raw = lib.dwg_read_data(new Uint8Array(dati), tipo);
  if (!raw) throw new Error("file non leggibile (versione DWG non supportata o file danneggiato)");
  const db = lib.convert(raw);
  try { lib.dwg_free(raw); } catch {}
  return converti(db, nome);
}

self.onmessage = async (ev) => {
  const { id, nome, dati, lettore } = ev.data;
  idCorrente = id;
  ultimo = -1;
  if (lettore !== "libredwg") {
    try {
      if (!rs) { self.postMessage({ id, stato: "avvio" }); rs = await initRs({ module_or_path: BASE + "ctdwg_bg.wasm" }); }
      self.postMessage({ id, stato: "leggo" });
      const modello = JSON.parse(leggi(new Uint8Array(dati), nome));
      if (!modello.ents.length) throw new Error("nessuna entità nello spazio modello");
      modello.lettore = "acadrust";
      self.postMessage({ id, ok: true, modello });
      return;
    } catch (e) {
      // riprova con libredwg in un worker nuovo: la memoria usata da acadrust viene liberata
      console.warn("acadrust non ha letto " + nome + ": " + (e?.message || e));
      self.postMessage({ id, ok: false, riprova: true, riavvia: true, dati, errore: String(e?.message || e) }, [dati]);
      return;
    }
  }
  try {
    if (!lib) { self.postMessage({ id, stato: "avvio" }); lib = await LibreDwg.create(BASE); }
    self.postMessage({ id, stato: "leggo" });
    const modello = conLibreDwg(nome, dati);
    if (!modello.ents.length) throw new Error("nessuna entità nello spazio modello");
    modello.lettore = "libredwg";
    self.postMessage({ id, ok: true, modello });
  } catch (e) {
    self.postMessage({ id, ok: false, errore: String(e?.message || e) });
  }
};
