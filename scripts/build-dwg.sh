#!/usr/bin/env bash
# Ricostruisce il lettore DWG/DXF in WebAssembly (dwg/, basato su acadrust) in app/vendor/ctdwg/.
# Serve Rust con il target wasm32-unknown-unknown e wasm-bindgen-cli 0.2.130:
#   rustup target add wasm32-unknown-unknown && cargo install wasm-bindgen-cli --version 0.2.130
# Il risultato è nel repository, così la build dell'app non richiede Rust.
set -euo pipefail
cd "$(dirname "$0")/.."
(cd dwg && cargo build --release --target wasm32-unknown-unknown)
wasm-bindgen --target web --no-typescript --out-dir app/vendor/ctdwg dwg/target/wasm32-unknown-unknown/release/ctdwg.wasm
ls -la app/vendor/ctdwg
