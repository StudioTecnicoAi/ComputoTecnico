#!/usr/bin/env bash
# Ricostruisce il lettore DWG/DXF (e il modulo di scrittura) in WebAssembly (dwg/, basato su acadrust) in app/vendor/ctdwg/.
# Serve Rust con il target wasm32-unknown-unknown e wasm-bindgen-cli 0.2.130:
#   rustup target add wasm32-unknown-unknown && cargo install wasm-bindgen-cli --version 0.2.130
# Prove della scrittura: (cd dwg && cargo test --release --features scrittura)
# Il risultato è nel repository, così la build dell'app non richiede Rust.
set -euo pipefail
cd "$(dirname "$0")/.."
# lettore (caricato all'apertura dei disegni)
(cd dwg && cargo build --release --target wasm32-unknown-unknown)
wasm-bindgen --target web --no-typescript --out-dir app/vendor/ctdwg dwg/target/wasm32-unknown-unknown/release/ctdwg.wasm
# lettore + scrittura DWG/DXF (caricato solo per «Scarica DWG/DXF»)
(cd dwg && cargo build --release --target wasm32-unknown-unknown --features scrittura --target-dir target/scrittura)
wasm-bindgen --target web --no-typescript --out-dir app/vendor/ctdwg --out-name ctdwg_scrivi dwg/target/scrittura/wasm32-unknown-unknown/release/ctdwg.wasm
ls -la app/vendor/ctdwg
