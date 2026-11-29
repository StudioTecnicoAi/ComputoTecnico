// Worker: legge DWG/DXF con libredwg (WebAssembly) e restituisce il modello compatto
import { LibreDwg, Dwg_File_Type } from "@mlightcad/libredwg-web";
import { converti } from "./converti.js";
let lib = null;
const BASE = new URL("./", self.location.href).href;
self.onmessage = async (ev) => {
  const { id, nome, dati } = ev.data;
  try {
    if (!lib) { self.postMessage({ id, stato: "avvio" }); lib = await LibreDwg.create(BASE); }
    self.postMessage({ id, stato: "leggo" });
    const tipo = /\.dxf$/i.test(nome) ? Dwg_File_Type.DXF : Dwg_File_Type.DWG;
    const raw = lib.dwg_read_data(new Uint8Array(dati), tipo);
    if (!raw) throw new Error("file non leggibile (versione DWG non supportata o file danneggiato)");
    const db = lib.convert(raw);
    try { lib.dwg_free(raw); } catch {}
    const modello = converti(db, nome);
    if (!modello.ents.length) throw new Error("nessuna entità nello spazio modello");
    self.postMessage({ id, ok: true, modello });
  } catch (e) {
    self.postMessage({ id, ok: false, errore: String(e?.message || e) });
  }
};
