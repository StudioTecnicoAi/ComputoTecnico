// Costruisce la versione web dell'app in dist/ (pagina, lettore DWG in WebAssembly)
import { build } from "esbuild";
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";

mkdirSync("dist/dwg", { recursive: true });

await build({
  entryPoints: ["app/src/app.jsx"], bundle: true, format: "iife", minify: true, jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' }, outfile: "dist/app.js", logLevel: "warning",
});
await build({
  entryPoints: ["app/src/dwgworker.js"], bundle: true, format: "esm", platform: "browser", minify: true,
  external: ["node:*"], outfile: "dist/dwg/worker.js", logLevel: "warning",
});
const wasm = "node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm";
copyFileSync(wasm, "dist/dwg/libredwg-web.wasm");

const css = readFileSync("app/src/stile.css", "utf8");
const js = readFileSync("dist/app.js", "utf8").replaceAll("</script", "<\\/script");
writeFileSync("dist/index.html", `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ComputoTecnico</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Semi+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600&display=swap">
<style>${css}</style></head><body>
<div id="root"></div>
<script>${js}</script>
</body></html>
`);
console.log("dist/ pronto");
