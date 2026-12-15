# ComputoTecnico

Editor di **computi metrici estimativi** che legge i **disegni DWG/DXF**: misuri lunghezze, aree e
conteggi sul disegno e li inserisci nelle voci del computo, collegati al disegno.

**[Scarica ComputoTecnico](https://github.com/StudioTecnicoAi/ComputoTecnico/releases/latest)** per
Windows, Mac e Linux · **[Guida](docs/GUIDA.md)** (la stessa del tasto «Guida» nel programma e di
[studiotecnico.ai/guide/computotecnico](https://studiotecnico.ai/guide/computotecnico))

## Cosa fa

- **Computo**: super categorie, categorie, sottocategorie, voci con misure (par.ug., lung., larg., H/peso),
  «vedi voce», imprese, quadro economico, annulla/ripeti, trascinamento delle voci.
- **Disegni DWG e DXF** letti nel computer, senza inviarli a nessun server: selezione di entità,
  layer e blocchi, misure di lunghezza, area e conteggio, calibrazione della scala. Le righe di misura
  restano collegate al disegno e si ricalcolano quando carichi una nuova versione del file.
- **Prezzari**: ognuno importa i propri (Excel, CSV, XML DEI, database SQLite); nessun prezzario è
  incluso nel programma.
- **SAL** per voce con quantità progressive e avanzamento per impresa e per capitolo.
- **Esportazione** in PDF ed Excel con anteprima di stampa e aspetto personalizzabile (colori,
  caratteri, logo, intestazioni). L'Excel ha formule vive e si riapre senza perdite.
- **AI collegata via MCP**: Claude Desktop o un'altra app compatibile leggono e modificano il computo
  aperto. Nessuna AI è inclusa e nessun dato esce dal computer se non lo decidi tu.
- **Riga di comando** (`computotecnico`): gli stessi strumenti dell'AI sui file `.computo.json`,
  senza aprire il programma, per script e altri agenti (vedi la guida, «Da riga di comando»).

## Struttura

- `app/src/`: l'interfaccia (React) e la logica del computo.
- `app/src/converti.js`, `visore.js`, `disegno.jsx`: lettura e visualizzazione dei disegni.
- `app/src/esporta/`: PDF, Excel e anteprima di stampa.
- `app/src/guida.js`: la guida d'uso (tasto «Guida», F1). `docs/GUIDA.md` si genera da lì con `npm run guida`;
  il sito ne tiene una copia in `src/lib/guide/computotecnico.js`.
- `app/src/importa.js`: importazione dei prezzari.
- `desktop/`: app desktop (Electron); `mcp.cjs` è il server MCP che le AI avviano.
- `scripts/build.mjs`: costruzione dell'interfaccia in `dist/`.
- `cli/computotecnico.mjs`: la riga di comando; `scripts/build-cli.mjs` la impacchetta in `dist-cli/`.
- `.github/workflows/rilascio.yml`: installatori per Windows, Mac e Linux (un tag `vX.Y.Z` crea la release).

## Sviluppo

```bash
npm install
npm run desktop        # costruisce e apre l'app desktop
npm run pacchetto      # installatore per il sistema in uso, in release/
npm run cli            # riga di comando in dist-cli/ (poi «npm link» per il comando computotecnico)
```

## Licenza

ComputoTecnico è software libero, distribuito con licenza
**GNU General Public License v3.0 o successive** (vedi [LICENSE](LICENSE)).

La lettura dei file DWG e DXF usa [acadrust](https://crates.io/crates/acadrust) (licenza MPL-2.0),
compilato in WebAssembly insieme al codice in `dwg/`. Come lettore di riserva, se acadrust non apre un
file, resta [libredwg-web](https://github.com/mlightcad/libredwg-web), basato su
[GNU LibreDWG](https://www.gnu.org/software/libredwg/), anch'esso con licenza GPL-3.0.

I prezzari commerciali (per esempio DEI) sono protetti da diritti d'autore: non vanno inseriti nel
repository né distribuiti con il programma.

## Componenti di terze parti

| Componente | Uso | Licenza |
|---|---|---|
| React | interfaccia | MIT |
| acadrust (in `app/vendor/ctdwg`, sorgente in `dwg/`) | lettura DWG e DXF | MPL-2.0 |
| @mlightcad/libredwg-web | lettura DWG (riserva) | GPL-3.0 |
| ExcelJS | export e lettura Excel | MIT |
| jsPDF, jspdf-autotable | export PDF | MIT |
| pdf.js (pdfjs-dist) | anteprima di stampa | Apache-2.0 |
| sql.js | importazione di prezzari SQLite | MIT |
| Electron, electron-builder | app desktop e installatori | MIT |
| IBM Plex Sans, IBM Plex Mono, Barlow Semi Condensed | caratteri (`app/font`) | SIL Open Font License 1.1 |
