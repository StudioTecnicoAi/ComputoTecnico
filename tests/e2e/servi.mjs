// Server statico minimo per i test Playwright: serve dist/ in http su localhost (niente dipendenze).
// Uso: node tests/e2e/servi.mjs [cartella] [porta]
import http from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, resolve } from "node:path";

const CARTELLA = resolve(process.argv[2] || "dist");
const PORTA = Number(process.argv[3] || 4173);
const TIPI = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".png": "image/png",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".pdf": "application/pdf",
};

http.createServer(async (req, res) => {
  const percorso = decodeURIComponent(new URL(req.url, "http://localhost").pathname).replace(/\/$/, "/index.html");
  const file = join(CARTELLA, percorso);
  if (!file.startsWith(CARTELLA)) { res.writeHead(403); return res.end(); }
  try {
    const dati = await readFile(file);
    res.writeHead(200, { "content-type": TIPI[extname(file)] || "application/octet-stream" });
    res.end(dati);
  } catch {
    res.writeHead(404); res.end();
  }
}).listen(PORTA, () => console.log(`${CARTELLA} su http://localhost:${PORTA}`));
