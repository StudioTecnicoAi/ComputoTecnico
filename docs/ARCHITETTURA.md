# Architettura di ComputoTecnico (programma desktop)

Descrizione pensata per riusare lo stesso schema in altre app per studi tecnici:
un programma desktop gratuito, che lavora sui file dell'utente, con l'AI dell'utente collegata via MCP,
e la stessa interfaccia riutilizzabile per una versione online in abbonamento.

## 1. L'idea di fondo

- **Un solo codice di interfaccia** (React) per tre destinazioni: programma desktop (Electron), versione online
  (servita da un'app Base44) e, all'inizio, un artifact di claude.ai. Cambia solo il modo in cui si leggono
  e salvano i dati.
- **La logica sta fuori dall'interfaccia**, in moduli JavaScript puri (calcoli, prezzari, strumenti per l'AI):
  così la stessa logica gira nel browser, nel programma desktop e sul server della versione online.
- **I dati restano all'utente**: nel desktop i computi sono file sul suo disco, i disegni si leggono in locale,
  niente account e niente server nostri.
- **L'AI è dell'utente**: non integriamo un modello. Esponiamo strumenti via MCP (Model Context Protocol) e
  l'utente collega Claude Desktop, Cursor o un'altra app compatibile. Nessun costo di AI per noi.

## 2. Tecnologie

| Parte | Scelta | Perché |
|---|---|---|
| Interfaccia | React 18, CSS scritto a mano, nessun framework UI | leggera, nessuna dipendenza da piattaforma |
| Build | esbuild con uno script (`scripts/build.mjs`), niente Vite/webpack | veloce, un file di configurazione, più uscite |
| Programma desktop | Electron 45 | stesso codice web, accesso a file e processi locali |
| Installatori | electron-builder 26 (NSIS per Windows, DMG per Mac, AppImage per Linux) | un solo comando per i tre sistemi |
| Disegni DWG/DXF | acadrust (Rust → WebAssembly, `dwg/`) in un Web Worker; `@mlightcad/libredwg-web` di riserva | legge i disegni nel browser, senza server né AutoCAD |
| Esportazioni | jsPDF + jspdf-autotable, ExcelJS, pdf.js (anteprima), sql.js (prezzari SQLite) | tutto lato client |
| Caratteri | file TTF/WOFF2 inclusi nel pacchetto | niente Google Fonts: funziona offline, nessuna chiamata esterna |
| Rilascio | GitHub Actions su Windows, Mac e Linux | installatori costruiti e pubblicati in automatico |
| Licenza | GPL-3.0-or-later | open source; componenti di terzi elencati nel README |

## 3. Struttura del repository

```
app/src/          interfaccia e logica (stesso codice per desktop e online)
  app.jsx           componente principale; legge i flag DESKTOP / ONLINE / LOCALE
  calc.js           calcoli del computo (misure, importi, SAL) — puro, senza interfaccia
  prezzariodati.js  ricerca e lettura prezzari — puro, usato anche sul server
  strumenti.js      gli strumenti per l'AI (nome, descrizione, schema, esecuzione) — condivisi
  strumentiDisegno.js  strumenti per l'AI sul disegno (leggi, misura, righe collegate, apri da disco)
  misureDisegno.js  calcoli sul modello del disegno (aree, lunghezze, regole) — puro, usato anche sul server
  elencoComputi.jsx pagina iniziale «I miei computi»
  importa.js        importatori: Excel/CSV, XML DEI, SQLite, JSON
  esporta/          PDF ed Excel (caricati solo quando servono)
  dwgworker.js      lettura DWG/DXF in un Web Worker (acadrust; libredwg + converti.js di riserva)
  converti.js       modello del disegno dal database di libredwg (solo lettore di riserva)
  locale.js         salvataggio nel browser / file (versione senza server)
  online.js         adattatore per la versione online (dati su Base44)
  server/mcpOnline.js  gli strumenti MCP impacchettati per il server della versione online
desktop/
  main.cjs          processo principale di Electron
  preload.cjs       ponte sicuro tra interfaccia e sistema (window.ctDesktop)
  mcp.cjs           server MCP che lanciano Claude Desktop & co.
  aggiornamenti.cjs controllo e installazione degli aggiornamenti dalle release di GitHub
  account.cjs       collegamento facoltativo all'account di app.studiotecnico.ai
cli/computotecnico.mjs  riga di comando: gli strumenti dell'AI sui file .computo.json
scripts/build.mjs   build di tutte le uscite
scripts/build-cli.mjs   build della riga di comando in dist-cli/
build/              icone degli installatori
.github/workflows/rilascio.yml   build e rilascio automatico
docs/               guida utente, immagini, file d'esempio
```

## 4. Come si collegano i pezzi nel programma desktop

```
┌──────────── ComputoTecnico (Electron) ─────────────┐
│  Finestra (React, servita da app:// = cartella dist)│
│        │ window.ctDesktop (preload, contextBridge)  │
│        ▼                                            │
│  Processo principale (main.cjs)                     │
│   - dialoghi Apri/Salva, file .computo.json         │
│   - prezzari in userData/prezzari                   │
│   - piccolo server HTTP su 127.0.0.1 (porta casuale,│
│     chiave segreta in userData/mcp.json)            │
└───────────────▲─────────────────────────────────────┘
                │ HTTP locale con chiave
┌───────────────┴──────────┐        stdio (JSON-RPC MCP)
│ desktop/mcp.cjs          │◄──────────────────────── Claude Desktop / Cursor / …
│ (lo avvia l'app dell'AI) │
└──────────────────────────┘
```

**Sicurezza della finestra.** `contextIsolation: true`, `sandbox: true`, nessun accesso a Node dalla pagina.
La pagina vede solo le funzioni esposte dal preload (`salvaComputo`, `apriComputo`, `prezzari.*`, `mcp.*`).
L'interfaccia è servita con un protocollo proprio `app://` registrato come sicuro, invece di `file://`:
così funzionano fetch, Web Worker e WebAssembly come su un sito.

**Come funziona MCP sul desktop.**
1. All'avvio l'interfaccia registra i suoi strumenti (da `strumenti.js`) presso il processo principale.
2. Il processo principale apre un server HTTP solo su `127.0.0.1`, porta casuale, e scrive porta e chiave in
   `userData/mcp.json`.
3. Claude Desktop avvia `mcp.cjs` usando **lo stesso eseguibile del programma** con
   `ELECTRON_RUN_AS_NODE=1`: non serve installare Node. `mcp.cjs` legge porta e chiave e inoltra ogni
   chiamata al programma aperto.
4. L'AI lavora sul computo **visibile a schermo**: le modifiche compaiono subito e si annullano con Ctrl+Z.
5. Il pulsante **"Collega AI"** scrive da solo la voce nel `claude_desktop_config.json` dell'utente.

`mcp.cjs` è escluso dall'archivio asar (`asarUnpack`), perché un processo esterno deve poterlo eseguire.

## 5. Build

`scripts/build.mjs` produce, con esbuild:
- `dist/app.js` + `index.html`: l'interfaccia (un solo file IIFE);
- `dist/dwg/worker.js` + `ctdwg_bg.wasm` (acadrust) e `libredwg-web.wasm` (riserva): il lettore DWG;
- `dist/lib/esporta.js`: le librerie pesanti (PDF, Excel, pdf.js, sql.js), caricate solo quando si esporta;
- `dist/font/`: i caratteri;
- `dist-server/mcpOnline.js`: gli strumenti MCP per il server della versione online.

Con le variabili `ONLINE=1 OUT=dist-online` lo stesso build produce la versione online: il flag `__ONLINE__`
attiva `online.js`, che offre all'interfaccia la stessa interfaccia dati ma salvando su Base44.

Comandi: `npm run desktop` (prova), `npm run pacchetto:win|mac|linux` (installatori), `npm run online`,
`npm run cli` (riga di comando: `dist-cli/computotecnico.mjs` + `ctdwg_bg.wasm`).

## 6. Rilascio

- Il workflow GitHub `rilascio.yml` costruisce gli installatori su `windows-latest`, `macos-latest` e
  `ubuntu-latest` e, se la release `v<versione di package.json>` non esiste, la crea e allega i file.
- I nomi dei file sono fissi (`ComputoTecnico-win-x64.exe`, `-mac-arm64.dmg`, `-mac-x64.dmg`,
  `-linux-x86_64.AppImage`): il sito li scarica con
  `github.com/<org>/<repo>/releases/latest/download/<nome>`, quindi i link non cambiano tra una versione e l'altra.
- Per una nuova versione basta alzare `version` in `package.json` e pubblicare su `main`.
- Dalla 0.1.2 il programma controlla da solo le release (all'avvio, una volta al giorno, e da Aiuto ›
  Verifica aggiornamenti): su Windows scarica l'installatore e lo esegue in silenzio, su Linux sostituisce
  l'AppImage, sul Mac (app non firmata, niente aggiornamento automatico di sistema) scarica e apre il .dmg.
- Gli installatori non sono firmati: Windows mostra "PC protetto" e il Mac chiede "Apri comunque".
  La guida spiega i passaggi. Per toglierli servono un certificato di firma Windows e un account Apple Developer.

## 7. Versione online (stesso codice)

- L'app Base44 (TanStack Start, su Cloudflare Workers) serve il programma in `/app/` copiando `dist-online`.
- Account, abbonamento (Stripe), prezzari regionali, voucher ed email sono nell'app Base44.
- Il server MCP online usa gli stessi strumenti (`mcpOnline.js`), ma lavora sui computi salvati nell'account
  invece che sul computo aperto a schermo; i client si collegano con OAuth.
- Limite da ricordare: il server gira su Cloudflare Workers (128 MB di memoria, niente file system), quindi i
  dati grandi (prezzari) sono divisi in un indice leggero più parti per capitolo caricate solo quando servono.
- Il server non sa leggere i DWG: quando l'utente apre un disegno nell'app, il modello già convertito (JSON
  compresso) va tra i suoi file privati con un record `Disegno`; gli strumenti sul disegno lo leggono da lì.

### Il desktop collegato all'account (facoltativo)

- Accesso: `account.cjs` apre un server HTTP su `127.0.0.1` (porta casuale) e nel browser la pagina
  `/desktop?porta=…&stato=…` dell'app online. Con «Collega il programma» la pagina rimanda il token di sessione a
  `http://127.0.0.1:<porta>/accesso`; il programma controlla `stato`, verifica il token e lo salva in
  `userData/account.json`, cifrato con `safeStorage` quando il sistema lo permette.
- Il token resta nel processo principale. L'interfaccia chiede solo le operazioni ammesse (`/api/desktop/*`,
  `/api/regionali*`) tramite `window.ctDesktop.account`.
- API dell'app online (`src/lib/desktop.server.js`): elenco, apertura, creazione, salvataggio ed eliminazione dei
  computi, caricamento e lettura dei disegni. Creare e salvare richiede la prova o l'abbonamento attivo (402). Il
  salvataggio manda `aggiornato` (la `updated_date` letta all'apertura): se nel frattempo è cambiata, risponde 409
  e il programma chiede se sovrascrivere (con `sovrascrivi: true`).
- I disegni di un computo dell'account vanno tra i file privati come online (record `Disegno`, campo `asset`).

## 8. Ricetta per una nuova app dello stesso tipo

1. Copia lo scheletro: `scripts/build.mjs`, `desktop/` (main, preload, mcp), `rilascio.yml`, la sezione
   `build` di `package.json`. Cambia `appId`, `productName`, icone.
2. Scrivi la **logica in moduli puri** (come `calc.js`): niente React, niente accesso a file.
3. Definisci gli **strumenti per l'AI in un solo file** (come `strumenti.js`): nome, descrizione chiara,
   schema dei parametri, funzione. Uno strumento di lettura che restituisce anche le "regole di lavoro"
   per l'AI, da chiamare per primo, rende l'AI molto più affidabile.
4. L'interfaccia accede ai dati solo tramite un **adattatore** (`window.ctDesktop` sul desktop, `online.js`
   online): così la stessa interfaccia gira ovunque.
5. Tieni le **librerie pesanti in un bundle separato** caricato su richiesta, e il lavoro lento (lettura file
   grandi) in un Web Worker.
6. Includi i caratteri nel pacchetto e non chiamare servizi esterni: il programma deve funzionare offline.
7. Pubblica con il workflow: alzi la versione, fai il push, gli installatori arrivano sulla pagina Release.

## Lettore DWG/DXF (acadrust)

Il lettore principale è in `dwg/`: un modulo Rust che usa [acadrust](https://crates.io/crates/acadrust)
(MPL-2.0) per aprire DWG e DXF e produce **direttamente** il modello compatto del visualizzatore
(lo stesso formato di `converti.js`: layer, entità con percorsi già trasformati, testi, lunghezze, aree,
blocchi esplosi, quote con la misura, multileader). Gli identificativi `h` degli elementi sono gli
handle del DWG in esadecimale, come con libredwg: le misure collegate restano valide.

- Il WebAssembly già compilato è in `app/vendor/ctdwg/` (nel repository, così la build dell'app e
  quella online non richiedono Rust). Per rigenerarlo dopo una modifica a `dwg/`:
  `scripts/build-dwg.sh` (serve Rust con il target `wasm32-unknown-unknown` e `wasm-bindgen-cli 0.2.130`).
- Il worker segnala l'avanzamento della lettura (percentuale nella barra di stato).
- Se acadrust non apre un file, il worker restituisce i dati e chiede di essere ricreato; l'app riprova
  con libredwg in un worker nuovo (così la memoria usata da acadrust viene liberata).
- Prove di sviluppo: `cargo run --release --example ispeziona -- file.dwg HANDLE` stampa un'entità;
  `--example adxf -- file.dwg uscita.dxf` riscrive un DWG in DXF.

Differenze rispetto al lettore libredwg: gli archi in senso orario dei contorni dei retini sono letti
correttamente (prima alcuni contorni «saltavano» e gonfiavano l'area), le ellissi con estrusione
negativa restano al loro posto, e si leggono multileader e serie di blocchi (MINSERT).

## Note sul disegno

Le note per l'AI stanno nel computo, in `disegni[i].note`: `{num, testo, x, y, riquadro?:[x0,y0,x1,y1],
h?:[handle], stato:"aperta"|"fatta", quando, esito?}` (coordinate del disegno). Il visualizzatore le
disegna (`Visore.setNote`), il pannello Disegno le crea con lo strumento «nota». Gli strumenti per l'AI
(`strumentiDisegno.js`): `leggi_note_disegno` (analisi di ogni nota sul modello: riquadro in metri,
elementi per layer, figure chiuse, blocchi, quote, testi; per i punti la figura che li contiene e i testi
vicini), `aggiorna_nota_disegno` (fatta/aperta con esito), e il parametro `nota` di `misura_disegno` e
`aggiungi_misure_da_disegno` (con `riquadro_nota` la riga misura il riquadro stesso, collegata con i suoi
vertici). Le funzioni di calcolo sono in `misureDisegno.js`, usate anche dal server online.

## Riga di comando

`cli/computotecnico.mjs` espone da terminale **gli stessi strumenti** che vedono l'assistente e le AI
collegate via MCP: li costruisce con `strumentiMcp` e `strumentiDisegno`, quindi nomi, parametri
(JSON Schema) e risposte sono identici e non c'è una seconda implementazione da tenere allineata.
Un nuovo strumento aggiunto a `strumenti.js` compare da solo anche nella CLI.

- **Computo**: `getC`/`setC` lavorano sul file `.computo.json` passato come argomento. Il file si
  riscrive (in modo atomico, file temporaneo + rinomina) solo se lo strumento riesce e ha cambiato
  qualcosa; con `--prova` non si scrive. Il formato è quello di «Salva»: il computo più
  `_disegni_dati` con i modelli dei disegni aperti, così il programma lo riapre con disegni e righe collegate.
- **Prezzari**: gli stessi file del programma desktop nella cartella dati (`prezzari/elenco.json` +
  `<id>.json`, `regionali/elenco.json` + `<id>.json.gz`), oppure una cartella qualsiasi con `--prezzari`.
  I regionali dell'abbonamento si usano solo se il programma li ha già scaricati; la CLI non si collega all'account.
- **Disegni**: `apri_disegno` usa lo stesso WebAssembly di acadrust del programma (caricato solo quando
  serve). Il lettore di riserva LibreDWG non c'è; con `sostituisci` le righe collegate non vengono
  ricalcolate (si aggiornano riaprendo il disegno nel programma).
- **Argomenti**: `--param valore` convertiti secondo lo schema (numeri anche con la virgola, liste
  ripetendo l'opzione o in JSON), oppure `--json '{…}'` / JSON sull'ingresso standard con `--json`.
  Risultato su stdout, messaggi su stderr; uscita 0 riuscito, 1 errore dello strumento, 2 uso sbagliato.
- Strumenti che esistono solo nel programma aperto (`elenca_computi`, `apri_computo`, `crea_computo`)
  sono sostituiti dal file passato e dal comando `nuovo`.
