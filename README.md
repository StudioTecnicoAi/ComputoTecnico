# ComputoTecnico

Editor di **computi metrici estimativi** che legge i **disegni DWG/DXF**: misuri lunghezze, aree e
conteggi sul disegno e li inserisci nelle voci del computo, collegati al disegno.

> Progetto in sviluppo: questa è la prima versione del codice, portata dal prototipo.
> Le istruzioni di installazione arriveranno con i primi rilasci per Windows e macOS.

## Cosa fa

- **Computo**: super categorie, categorie, sottocategorie, voci con misure (par.ug., lung., larg., H/peso),
  «vedi voce», imprese, quadro economico, annulla/ripeti, trascinamento delle voci.
- **Disegni DWG e DXF** letti nel computer, senza inviarli a nessun server: selezione di entità,
  layer e blocchi, misure di lunghezza, area e conteggio, calibrazione della scala. Le righe di misura
  restano collegate al disegno e si ricalcolano quando carichi una nuova versione del file.
- **Prezzari**: ognuno carica i propri prezzari (nessun prezzario è incluso nel programma).
- **SAL** per voce con quantità progressive e avanzamento per impresa e per capitolo.
- **Esportazione** in Excel e PDF.
- **AI**: un server MCP (in sviluppo) permetterà di collegare la propria AI per leggere e modificare
  il computo.

## Struttura

- `app/src/`: l'interfaccia (React) e la logica del computo.
- `app/src/converti.js`, `visore.js`, `disegno.jsx`: lettura e visualizzazione dei disegni.
- `scripts/build.mjs`: costruzione della versione web in `dist/`.

```bash
npm install
npm run build
```

## Licenza

ComputoTecnico è software libero, distribuito con licenza
**GNU General Public License v3.0 o successive** (vedi [LICENSE](LICENSE)).

La lettura dei file DWG usa [libredwg-web](https://github.com/mlightcad/libredwg-web), basato su
[GNU LibreDWG](https://www.gnu.org/software/libredwg/), anch'esso con licenza GPL-3.0.

I prezzari commerciali (per esempio DEI) sono protetti da diritti d'autore: non vanno inseriti nel
repository né distribuiti con il programma.

## Componenti di terze parti

| Componente | Uso | Licenza |
|---|---|---|
| React | interfaccia | MIT |
| @mlightcad/libredwg-web | lettura DWG | GPL-3.0 |
| ExcelJS | export e lettura Excel | MIT |
| jsPDF, jspdf-autotable | export PDF | MIT |
| pdf.js (pdfjs-dist) | anteprima di stampa | Apache-2.0 |
| IBM Plex Sans, Barlow Semi Condensed | caratteri del PDF (`app/font`) | SIL Open Font License 1.1 |
