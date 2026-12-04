// Costruisce la riga di comando in dist-cli/: un solo file .mjs più il lettore DWG in WebAssembly.
// Si usa con: node dist-cli/computotecnico.mjs …  (oppure npm link / npm i -g . per il comando «computotecnico»)
import { build } from "esbuild";
import { mkdirSync, copyFileSync, readFileSync, chmodSync } from "node:fs";

const OUT = "dist-cli";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
mkdirSync(OUT, { recursive: true });
await build({
  entryPoints: ["cli/computotecnico.mjs"], bundle: true, format: "esm", platform: "node", target: "node18",
  define: { __VERSIONE__: JSON.stringify(version) }, outfile: OUT + "/computotecnico.mjs", logLevel: "warning",
  banner: { js: "// ComputoTecnico (GPL-3.0) — riga di comando. Sorgente: cli/computotecnico.mjs" },
});
copyFileSync("app/vendor/ctdwg/ctdwg_bg.wasm", OUT + "/ctdwg_bg.wasm");
chmodSync(OUT + "/computotecnico.mjs", 0o755);
console.log("riga di comando pronta in " + OUT + "/");
