// Worker DWG per la versione locale: il wasm arriva dal file HTML (nessun fetch)
import { LibreDwg, Dwg_File_Type, createModule } from "@mlightcad/libredwg-web";
import { converti } from "./converti.js";
let lib = null;
let wasm = null;
self.onmessage = async (ev) => {
  const d = ev.data;
  if (d.init) { wasm = d.init; return; }
  const { id, nome, dati } = d;
  try {
    if (!lib) {
      self.postMessage({ id, stato: "avvio" });
      const inst = await createModule({ wasmBinary: wasm });
      lib = LibreDwg.createByWasmInstance(inst);
    }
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
