// Worker: riscrive il DWG/DXF originale con le linee e polilinee disegnate in ComputoTecnico.
// Usa il modulo acadrust con la scrittura (app/vendor/ctdwg/ctdwg_scrivi*, da scripts/build-dwg.sh), caricato
// solo quando si scarica un disegno: il lettore di tutti i giorni resta più leggero.
import initRs, { scrivi } from "../vendor/ctdwg/ctdwg_scrivi.js";

const BASE = new URL("./", self.location.href).href;
let pronto = null;

self.onmessage = async (ev) => {
  const { id, dati, geo, layers, colore, formato } = ev.data;
  try {
    if (!pronto) { self.postMessage({ id, stato: "avvio" }); pronto = initRs({ module_or_path: BASE + "ctdwg_scrivi_bg.wasm" }); }
    await pronto;
    self.postMessage({ id, stato: "scrivo" });
    const out = scrivi(new Uint8Array(dati), new Float64Array(geo), layers, colore, formato);
    self.postMessage({ id, ok: true, dati: out.buffer }, [out.buffer]);
  } catch (e) {
    self.postMessage({ id, ok: false, errore: String(e?.message || e) });
  }
};
