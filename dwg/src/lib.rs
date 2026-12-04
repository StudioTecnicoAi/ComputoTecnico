// Lettore DWG/DXF di ComputoTecnico per WebAssembly, basato su acadrust (MPL-2.0).
// leggi(dati, nome) -> JSON del modello compatto del visualizzatore (vedi modello.rs).

mod aci;
pub mod modello;

use std::io::Cursor;
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
extern "C" {
    // definita dal worker: riceve l'avanzamento della lettura in millesimi (0..1000)
    #[wasm_bindgen(js_namespace = globalThis, js_name = ctdwgAvanzamento)]
    fn avanzamento(v: u16);
}

/// Apre un DWG o un DXF (riconosciuto dal contenuto) e restituisce il documento.
pub fn apri(dati: Vec<u8>, avanza: Option<std::sync::Arc<dyn Fn(u16) + Send + Sync>>) -> Result<acadrust::CadDocument, String> {
    let dwg = dati.len() > 6 && &dati[0..4] == b"AC10" || dati.starts_with(b"AC1.");
    if dwg {
        let mut r = acadrust::DwgReader::from_stream(Cursor::new(dati));
        if let Some(f) = avanza {
            r.set_progress_callback(f);
        }
        r.read().map_err(|e| e.to_string())
    } else {
        acadrust::DxfReader::from_reader(Cursor::new(dati))
            .and_then(|r| r.read())
            .map_err(|e| e.to_string())
    }
}

#[wasm_bindgen]
pub fn leggi(dati: Vec<u8>, nome: &str) -> Result<String, JsValue> {
    let doc = apri(dati, Some(std::sync::Arc::new(|v| avanzamento(v)))).map_err(|e| JsValue::from_str(&e))?;
    Ok(modello::converti(&doc, nome))
}

#[wasm_bindgen]
pub fn versione() -> String {
    "acadrust 0.6.9".into()
}
