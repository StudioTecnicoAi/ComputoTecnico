// Uso: cargo run --release --example ispeziona -- file.dwg HANDLE_HEX
use acadrust::entities::*;
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let doc = ctdwg::apri(std::fs::read(&a[1]).unwrap(), None).unwrap();
    let h = u64::from_str_radix(&a[2], 16).unwrap();
    match doc.get_entity(acadrust::types::Handle::new(h)) {
        Some(EntityType::Hatch(x)) => { for p in &x.paths { for e in &p.edges { println!("{:?}", e); } println!("--"); } }
        Some(e) => println!("{:?}", e),
        None => println!("non trovato"),
    }
}
