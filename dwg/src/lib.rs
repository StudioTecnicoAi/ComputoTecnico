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

#[cfg(feature = "scrittura")]
/// Riscrive il disegno originale con in più gli elementi disegnati in ComputoTecnico.
/// `layers` sono i nomi dei layer usati, uno per riga; `geo` è un elenco piatto: per ogni elemento
/// [chiuso (0/1), indice del layer, numero vertici, x, y, bulge, x, y, bulge, ...].
/// I layer che il disegno non ha ancora si creano con il colore `colore`; quelli esistenti restano come sono.
/// Un elemento di due vertici dritti diventa una LINE, gli altri una LWPOLYLINE.
/// `formato` è "dwg" o "dxf"; il DWG esce nella versione del file originale.
pub fn scrivi_con_aggiunte(dati: Vec<u8>, geo: &[f64], layers: &str, colore: i16, formato: &str) -> Result<Vec<u8>, String> {
    use acadrust::{tables::TableEntry, Color, EntityType, Layer, Line, LwPolyline};
    let mut doc = apri(dati, None)?;
    let nomi: Vec<&str> = layers.split('\n').map(|n| n.trim()).collect();
    let mut i = 0usize;
    while i + 2 < geo.len() {
        let chiuso = geo[i] != 0.0;
        let layer = nomi.get(geo[i + 1] as usize).copied().filter(|n| !n.is_empty()).unwrap_or("COMPUTOTECNICO");
        let n = geo[i + 2] as usize;
        i += 3;
        if i + 3 * n > geo.len() || n < 2 {
            return Err("dati degli elementi incompleti".into());
        }
        let v = &geo[i..i + 3 * n];
        i += 3 * n;
        if !doc.layers.contains(layer) {
            let mut l = Layer::new(layer);
            l.color = Color::from_index(colore);
            l.set_handle(doc.allocate_handle());
            doc.layers.add(l).map_err(|e| e.to_string())?;
        }
        let mut e = if n == 2 && !chiuso && v[2] == 0.0 {
            EntityType::Line(Line::from_coords(v[0], v[1], 0.0, v[3], v[4], 0.0))
        } else {
            let mut p = LwPolyline::new();
            for k in 0..n {
                p.add_point_with_bulge(acadrust::types::Vector2::new(v[3 * k], v[3 * k + 1]), v[3 * k + 2]);
            }
            p.is_closed = chiuso;
            EntityType::LwPolyline(p)
        };
        let c = e.common_mut();
        c.layer = layer.to_string();
        c.color = Color::ByLayer;
        doc.add_entity(e).map_err(|e| e.to_string())?;
    }
    if formato == "dwg" {
        acadrust::DwgWriter::write_to_vec(&doc).map_err(|e| e.to_string())
    } else {
        acadrust::DxfWriter::new(&doc).write_to_vec().map_err(|e| e.to_string())
    }
}

#[cfg(feature = "scrittura")]
#[wasm_bindgen]
pub fn scrivi(dati: Vec<u8>, geo: Vec<f64>, layers: &str, colore: i16, formato: &str) -> Result<Vec<u8>, JsValue> {
    scrivi_con_aggiunte(dati, &geo, layers, colore, formato).map_err(|e| JsValue::from_str(&e))
}
