#![cfg(feature = "scrittura")]
// Prova: il disegno di esempio riscritto con due elementi aggiunti si rilegge con gli elementi in più.
use ctdwg::{apri, scrivi_con_aggiunte};

#[test]
fn aggiunte_in_dxf_e_dwg() {
    let dati = std::fs::read("../docs/esempio/pianta-esempio.dxf").unwrap();
    let prima = apri(dati.clone(), None).unwrap().entities().count();
    // una linea su un layer nuovo e un rettangolo chiuso con un lato ad arco su un layer che il disegno ha già
    let doc0 = apri(dati.clone(), None).unwrap();
    let esistente = doc0.entities().next().unwrap().common().layer.clone();
    let layers = format!("COMPUTOTECNICO\n{esistente}");
    let geo = [0.0, 0.0, 2.0, 0.0, 0.0, 0.0, 100.0, 0.0, 0.0,
               1.0, 1.0, 4.0, 0.0, 0.0, 0.0, 50.0, 0.0, 0.0, 50.0, 50.0, 1.0, 0.0, 50.0, 0.0];
    for f in ["dxf", "dwg"] {
        let out = scrivi_con_aggiunte(dati.clone(), &geo, &layers, 6, f).unwrap();
        if f == "dwg" { std::fs::write("/tmp/prova-aggiunte.dwg", &out).unwrap(); } else { std::fs::write("/tmp/prova-aggiunte.dxf", &out).unwrap(); }
        let doc = apri(out, None).unwrap();
        let nuove = doc.entities().filter(|e| e.common().layer == "COMPUTOTECNICO").count();
        assert_eq!(doc.entities().count(), prima + 2, "{f}");
        assert_eq!(nuove, 1, "{f}");
        assert_eq!(doc.layers.iter().count(), doc0.layers.iter().count() + 1, "{f}: un solo layer nuovo");
        assert!(doc.layers.contains("COMPUTOTECNICO"));
    }
}

// Prova su DWG veri (tra quelli di prova di acadrust): si riscrivono e si rileggono con tutti gli elementi.
#[test]
#[ignore]
fn giro_dwg_veri() {
    let geo = [1.0, 0.0, 3.0, 0.0, 0.0, 0.0, 10.0, 0.0, 0.5, 10.0, 10.0, 0.0];
    for p in std::env::var("CTDWG_FILE").unwrap().split(':') {
        let dati = std::fs::read(p).unwrap();
        let prima = apri(dati.clone(), None).unwrap().entities().count();
        let out = scrivi_con_aggiunte(dati, &geo, "COMPUTOTECNICO", 6, "dwg").unwrap_or_else(|e| panic!("{p}: {e}"));
        let nome = format!("/tmp/giro-{}", std::path::Path::new(p).file_name().unwrap().to_string_lossy());
        std::fs::write(&nome, &out).unwrap();
        let dopo = apri(out, None).unwrap().entities().count();
        println!("{p}: {prima} -> {dopo}");
        assert_eq!(dopo, prima + 1, "{p}");
    }
}
