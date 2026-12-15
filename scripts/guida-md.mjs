// Scrive docs/GUIDA.md (la guida su GitHub, link delle release) da app/src/guida.js, che è anche la guida dentro
// il programma (tasto «Guida», F1) e la pagina studiotecnico.ai/guide/computotecnico.
//   node scripts/guida-md.mjs          → riscrive docs/GUIDA.md
//   node scripts/guida-md.mjs --prova  → esce con errore se docs/GUIDA.md non è aggiornata (lo usa npm test)
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import GUIDA from "../app/src/guida.js";
import { tipoBlocco } from "../app/src/guida/guida.js";

const testo = (t) => String(t);
function blocco(b) {
  switch (tipoBlocco(b)) {
    case "p": return testo(b);
    case "h": return `### ${testo(b.h)}`;
    case "elenco": return b.elenco.map((x) => `- ${testo(x)}`).join("\n");
    case "passi": return b.passi.map((x, i) => `${i + 1}. ${testo(x)}`).join("\n");
    case "nota": return `> ${testo(b.nota)}`;
    case "tasti": return ["| | |", "|---|---|", ...b.tasti.map(([k, v]) => `| ${k} | ${testo(v)} |`)].join("\n");
    case "codice": return "```\n" + b.codice + "\n```";
    case "immagine": return `![${b.alt ?? ""}](immagini/ct-${b.immagine}.jpg)`;
    default: throw new Error("blocco sconosciuto: " + JSON.stringify(b));
  }
}

export function guidaMarkdown(g = GUIDA) {
  const righe = [
    `# Guida di ${g.app}`,
    "",
    `<!-- Generata da app/src/guida.js con «node scripts/guida-md.mjs»: non modificarla a mano. -->`,
    "",
    g.introduzione,
    "",
    `La stessa guida è dentro il programma (tasto «Guida» o F1) e su ${g.sito.replace(/^https?:\/\//, "")}.`,
    "",
    ...g.capitoli.map((c, i) => `${i + 1}. [${c.titolo}](#${c.id})`),
  ];
  g.capitoli.forEach((c, i) => {
    righe.push("", "---", "", `<a id="${c.id}"></a>`, "", `## ${i + 1}. ${c.titolo}`, "");
    if (c.riassunto) righe.push(`*${c.riassunto}*`, "");
    for (const b of c.blocchi) righe.push(blocco(b), "");
  });
  return righe.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

// solo quando si lancia lo script (il test lo importa per guidaMarkdown e non deve riscrivere il file)
const lanciato = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (lanciato) {
  const file = new URL("../docs/GUIDA.md", import.meta.url);
  const md = guidaMarkdown();
  if (process.argv.includes("--prova")) {
    if (readFileSync(file, "utf8") !== md) { console.error("docs/GUIDA.md non è aggiornata: npm run guida"); process.exit(1); }
    console.log("docs/GUIDA.md aggiornata");
  } else {
    writeFileSync(file, md);
    console.log("scritta docs/GUIDA.md");
  }
}
