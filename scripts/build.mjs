// Costruisce la versione web dell'app in dist/ (pagina, lettore DWG in WebAssembly)
import { build } from "esbuild";
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from "node:fs";

// OUT=cartella di uscita; ONLINE=1 costruisce la versione online (app.studiotecnico.ai) con l'id dell'app Base44
const OUT = process.env.OUT || "dist";
const ONLINE = process.env.ONLINE === "1";
const VERSIONE = JSON.parse(readFileSync("package.json", "utf8")).version;
const APP_ID = process.env.CT_APP_ID || "6b0c9e6bdb69535bde6323a9";

for (const d of [OUT + "/dwg", OUT + "/lib", OUT + "/font", OUT + "/esempio"]) mkdirSync(d, { recursive: true });

await build({
  entryPoints: ["app/src/app.jsx"], bundle: true, format: "iife", minify: true, jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"', __ONLINE__: String(ONLINE), __VERSIONE__: JSON.stringify(VERSIONE), __CT_APP_ID__: JSON.stringify(APP_ID) }, outfile: OUT + "/app.js", logLevel: "warning",
});
await build({
  entryPoints: ["app/src/dwgworker.js"], bundle: true, format: "esm", platform: "browser", minify: true,
  external: ["node:*"], outfile: OUT + "/dwg/worker.js", logLevel: "warning",
});
// scrittura DWG/DXF con gli elementi disegnati: worker e modulo a parte, caricati solo quando si scarica
await build({
  entryPoints: ["app/src/dwgscrivi.js"], bundle: true, format: "esm", platform: "browser", minify: true,
  outfile: OUT + "/dwg/scrivi.js", logLevel: "warning",
});
// export PDF/Excel e anteprima: pacchetto a parte, caricato solo quando serve
await build({
  entryPoints: ["app/src/esporta/index.js"], bundle: true, format: "iife", platform: "browser", minify: true,
  define: { "process.env.NODE_ENV": '"production"', global: "globalThis" }, outfile: OUT + "/lib/esporta.js", logLevel: "warning",
  supported: { "top-level-await": true }, external: ["fs", "path", "crypto"],
});
copyFileSync("node_modules/sql.js/dist/sql-wasm.wasm", OUT + "/lib/sql-wasm.wasm");
// pianta dell'introduzione guidata online (dati inventati, la stessa dei test)
copyFileSync("docs/esempio/pianta-esempio.dxf", OUT + "/esempio/pianta-esempio.dxf");
// il carattere ESC grezzo (in una stringa) diventa la sequenza \x1b: stesso significato, file di solo testo
writeFileSync(OUT + "/lib/pdf.worker.min.mjs", readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8").replaceAll("\x1b", "\\x1b"));
for (const f of readdirSync("app/font")) if (/\.(ttf|txt)$/.test(f)) copyFileSync("app/font/" + f, OUT + "/font/" + f);
mkdirSync(OUT + "/font/ui", { recursive: true });
for (const f of readdirSync("app/font/ui")) copyFileSync("app/font/ui/" + f, OUT + "/font/ui/" + f);
// caratteri dell'interfaccia inclusi nell'app: funziona anche senza internet e non chiama servizi esterni
const ff = (fam, file, peso, stile = "normal") => `@font-face{font-family:"${fam}";src:url("font/${file}");font-weight:${peso};font-style:${stile};font-display:swap}`;
const fontCss = [
  ff("IBM Plex Sans", "ui/IBMPlexSans-Regular.woff2", 400), ff("IBM Plex Sans", "ui/IBMPlexSans-Italic.woff2", 400, "italic"),
  ff("IBM Plex Sans", "ui/IBMPlexSans-Medium.woff2", 500), ff("IBM Plex Sans", "ui/IBMPlexSans-SemiBold.woff2", 600), ff("IBM Plex Sans", "IBMPlexSans-Bold.ttf", 700),
  ff("IBM Plex Mono", "ui/IBMPlexMono-Regular.woff2", 400), ff("IBM Plex Mono", "ui/IBMPlexMono-Medium.woff2", 500), ff("IBM Plex Mono", "ui/IBMPlexMono-SemiBold.woff2", "600 700"),
  ff("Barlow Semi Condensed", "BarlowSemiCondensed-Regular.ttf", 400), ff("Barlow Semi Condensed", "BarlowSemiCondensed-SemiBold.ttf", "500 600"), ff("Barlow Semi Condensed", "BarlowSemiCondensed-Bold.ttf", 700),
].join("\n");
// strumenti del server MCP online, per il server dell'app Base44 (ESM, senza interfaccia)
await build({
  entryPoints: ["app/src/server/mcpOnline.js"], bundle: true, format: "esm", platform: "neutral", minify: false,
  outfile: "dist-server/mcpOnline.js", logLevel: "warning",
});
// lettore DWG: acadrust (app/vendor/ctdwg, generato da scripts/build-dwg.sh) e libredwg di riserva
copyFileSync("app/vendor/ctdwg/ctdwg_bg.wasm", OUT + "/dwg/ctdwg_bg.wasm");
copyFileSync("app/vendor/ctdwg/ctdwg_scrivi_bg.wasm", OUT + "/dwg/ctdwg_scrivi_bg.wasm");
copyFileSync("node_modules/@mlightcad/libredwg-web/wasm/libredwg-web.wasm", OUT + "/dwg/libredwg-web.wasm");

const css = readFileSync("app/src/stile.css", "utf8");
const js = readFileSync(OUT + "/app.js", "utf8").replaceAll("</script", "<\\/script");
writeFileSync(OUT + "/index.html", `<!doctype html>
<html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ComputoTecnico</title>
<style>${fontCss}\n${css}</style></head><body>
<div id="root"></div>
<script>${js}</script>
</body></html>
`);
console.log(OUT + "/ pronto");
