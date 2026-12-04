// Uso: cargo run --release --example adxf -- file.dwg uscita.dxf  (prova: riscrive un DWG in DXF)
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let doc = ctdwg::apri(std::fs::read(&a[1]).unwrap(), None).unwrap();
    acadrust::DxfWriter::new(&doc).write_to_file(&a[2]).unwrap();
}
