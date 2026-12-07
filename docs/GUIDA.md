# Guida di ComputoTecnico

ComputoTecnico è un programma per fare **computi metrici estimativi**, prendendo le misure
direttamente dai **disegni DWG e DXF**, con i **prezzari** che scegli tu e, se vuoi, con l'aiuto
della **tua AI** (Claude o un'altra app compatibile).

Senza account è **gratuito**, con fino a **5 computi salvati** su questo computer. Con l'abbonamento
(4,99 € al mese) i computi sono illimitati e sincronizzati con l'account, e hai i **prezzari regionali**
già pronti, l'assistenza e le novità in anteprima.

Tutto resta sul tuo computer: computi, disegni e prezzari non vengono inviati a nessuno. L'unica
eccezione è se scegli di collegare il tuo account di ComputoTecnico online (vedi «Il tuo account
online», più sotto).

---

## 1. Installazione

Scarica l'ultima versione dalla pagina
[Releases](https://github.com/StudioTecnicoAi/ComputoTecnico/releases/latest).

### Windows

1. Scarica `ComputoTecnico-…-win-x64.exe` e aprilo.
2. Windows potrebbe mostrare **«Windows ha protetto il PC»**: il programma non è ancora firmato con
   un certificato a pagamento. Fai clic su **Ulteriori informazioni › Esegui comunque**.
3. Segui l'installazione: puoi scegliere la cartella. Alla fine trovi ComputoTecnico nel menu Start
   e sul desktop.

### Mac

1. Scarica il file `.dmg` adatto al tuo Mac:
   - `…-mac-arm64.dmg` per i Mac con chip Apple (M1, M2, M3, M4…);
   - `…-mac-x64.dmg` per i Mac con processore Intel.

   Non sai quale hai? Menu  › Informazioni su questo Mac: alla voce «Chip» o «Processore».
2. Apri il `.dmg` e trascina **ComputoTecnico** nella cartella **Applicazioni**.
3. La prima volta macOS dice che lo sviluppatore non è identificato. Apri **Impostazioni di Sistema ›
   Privacy e sicurezza**, scorri in basso e fai clic su **Apri comunque** accanto a ComputoTecnico.
   (Sulle versioni meno recenti: tasto destro sull'app › Apri › Apri.)
4. Se macOS dice che l'app «è danneggiata», apri il Terminale e scrivi:

   ```bash
   xattr -cr /Applications/ComputoTecnico.app
   ```

   poi riapri l'app. Succede solo con app scaricate e non firmate; non è un problema del file.

### Linux

Scarica il file `.AppImage`, rendilo eseguibile (tasto destro › Proprietà › Permessi, oppure
`chmod +x ComputoTecnico-*.AppImage`) e aprilo.

---

### Aggiornamenti

ComputoTecnico controlla da solo, una volta al giorno all'avvio, se c'è una versione nuova e te la propone:
la scarica e la installa quando confermi, dopo aver chiuso il computo aperto (prima ti chiede se salvarlo).
Per controllare subito: pulsante **Verifica aggiornamenti** in fondo a **I miei computi**, accanto al numero
di versione, oppure menu **Aiuto › Verifica aggiornamenti…**. Non serve disinstallare la versione precedente.

## 2. Il primo computo

All'avvio ComputoTecnico mostra **I miei computi**: l'elenco dei computi che hai aperto o salvato
su questo computer. Da qui li apri con un clic, li **scarichi** (una copia del file oppure l'Excel)
o li **elimini** (il file va nel cestino del computer, quindi si può recuperare). Se un file è stato
spostato o cancellato, compare come «file non trovato» e puoi toglierlo dall'elenco.

1. **Nuovo computo** crea un computo vuoto e si apre sulla scheda **Dati computo**, perché si parte
   dalle informazioni iniziali:
   - intestazione e documento: oggetto, committente, comune, data, tecnico, codice pratica. Vanno
     in copertina e nelle intestazioni di PDF ed Excel;
   - **super categorie, categorie, sottocategorie e imprese**: il computo nuovo ha già le categorie
     più usate (impianto di cantiere, scavi, murature, …). Qui le rinomini, le riordini, ne aggiungi
     di nuove: l'ordine è quello dei capitoli nel computo e nell'Excel.
2. Passa alla scheda **Voci** e usa **+ Nuova voce**. Il computo è sempre modificabile: clic su una
   voce per aprire le righe di misura (par.ug., lung., larg., H/peso). Nelle celle puoi scrivere
   anche espressioni come `2,5+3,40`.
3. **Salva** (la prima volta chiede dove): il computo è un file `.computo.json` che puoi copiare,
   mettere in una cartella condivisa o mandare a un collega.
4. **Chiudi** chiude il computo e torna a I miei computi; se ci sono modifiche non salvate, prima ti
   chiede se salvarle.

Se il programma si chiude prima del salvataggio, alla riapertura ti propone di **riprendere** il
lavoro non salvato.

### Il tuo account online (facoltativo)

Se usi anche **ComputoTecnico online** (app.studiotecnico.ai, con la prova o l'abbonamento), puoi
collegare il programma al tuo account. Senza account il programma resta gratuito, con fino a 5 computi salvati.

1. Premi **Accedi** in alto a destra (oppure **Accedi all'account** in I miei computi).
2. Si apre il browser: accedi (se non l'hai già fatto) e premi **Collega il programma**. Poi torna
   al programma. L'accesso resta memorizzato: non serve rifarlo a ogni avvio.

In alto a destra compaiono il tuo nome (un clic apre le impostazioni dell'account nel browser) e **Esci**.

Da quel momento I miei computi mostra due gruppi:

- **Su questo computer**: i file `.computo.json`, come sempre;
- **Nel tuo account**: i computi salvati online. Li apri, li modifichi e il programma li salva
  direttamente nell'account (in alto compare **Account** al posto di **File**), quindi li ritrovi
  anche nel browser. Se lo stesso computo è stato modificato nel frattempo altrove (nell'app online o
  dall'AI collegata online), il programma te lo dice e scegli tu se sovrascrivere. Puoi sempre tenerne
  una copia sul computer con **Salva con nome…** oppure con **Scarica › Salva sul computer (JSON)**.

Con l'account collegato, **Salva** di un computo nuovo lo salva nell'account: lo ritrovi in I miei computi
e online, e da lì in poi si salva da solo. Per averne un file sul computer usa **Salva sul computer…**. I
computi aperti da un file restano su quel file.

Per portare un file nell'account: **Scarica › Copia nel tuo account**, sulla riga del computo. Anche i
disegni collegati vengono copiati.

Con l'account collegato trovi nel pannello Prezzario anche i **prezzari regionali** inclusi
nell'abbonamento. Per scollegare il programma: **Esci**, in alto a destra. I computi
restano nell'account.

## 3. Misure dal disegno

1. Pannello di destra › **Disegno › Apri DWG / DXF** (AutoCAD 2000 – 2018 e successivi).
2. Clic su una voce del computo per renderla **attiva**.
3. Scegli lo strumento (**Lunghezza**, **Area**, **Conteggio**) e seleziona le entità sul disegno, oppure
   disegna a mano. Le misure diventano righe della voce attiva, collegate al disegno.
4. Se il disegno cambia, riaprilo: le righe collegate si ricalcolano e quelle i cui elementi non
   esistono più vengono segnalate.

Appena apri un DWG, il riquadro **Scala del disegno** chiede in che unità è disegnato: propone quella
dedotta da quote e superfici (o dichiarata nel file) e mostra l'ingombro in metri, per controllo.
Conferma, oppure usa **Calibra con una distanza nota**. Puoi cambiarla dopo in **Unità disegno**, in basso.

Se il disegno non è in scala, usa **Calibra scala** su una quota nota.

**Disegnare a mano.** Il punto si aggancia a estremi, intersezioni, punti medi e linee del disegno, e ai
vertici della misura stessa (il nome dell'aggancio compare accanto al cursore; **Alt** lo disattiva).
Tenendo **Maiusc** il tratto resta orizzontale o verticale (orto). Mentre disegni vedi la misura totale e
la lunghezza del tratto in corso. Per chiudere la misura: tasto destro (trascinato sposta la vista), doppio clic
o Invio.

**Correggere una misura.** Dopo averla chiusa, trascina un vertice per spostarlo, trascina il **+** a metà
di un lato per aggiungere un vertice, e togline uno con doppio clic, tasto destro o **Canc**. Per un lato
curvo (muro ad arco, bovindo) fai clic con il tasto destro sul **+**: il lato diventa un arco, e trascinando
la sua maniglia ne cambi la curvatura (un altro clic destro lo raddrizza). Anche **Ctrl** mentre trascini il
**+** curva il lato invece di aggiungere un vertice. Lunghezze e aree tengono conto dell'arco. Il valore si
aggiorna mentre muovi. Per una riga già inserita, clic su **✎** accanto a **DWG** nella riga: la forma si
riapre sul disegno, la correggi e confermi con **Aggiorna la riga**.

**Disegnare sul DWG.** Con **Linea** ogni due clic nasce una linea, e si continua dall'ultimo punto; con
**Polilinea** fai clic sui vertici e finisci con tasto destro, doppio clic o Invio (finendo sul primo vertice
la polilinea si chiude). Aggancio e orto funzionano come nelle misure. Gli elementi disegnati sono arancioni e
si salvano nel computo insieme al disegno (Ctrl+Z li annulla). Con **Seleziona** fai clic su uno di essi per
spostarne i vertici, aggiungerne, farne archi, cancellarlo (**Canc**) o usarlo come misura.

**Layer.** Con Linea o Polilinea attive, sotto il disegno scegli **Disegna sul layer**: uno dei layer del DWG
(l'elemento prende il suo colore e si nasconde con lui) oppure uno nuovo (**Nuovo layer…**, arancione nel
programma). Se non scegli nulla si usa **COMPUTOTECNICO**. Il layer di un elemento già disegnato si cambia
selezionandolo.

**Scaricare il disegno.** **Scarica DWG** (o **DXF**) salva il file originale con in più i tuoi elementi,
ognuno sul suo layer: quelli nuovi vengono creati, quelli del disegno restano come sono. Se il disegno non è stato aperto in questa sessione, il programma ti chiede di
scegliere di nuovo il file originale: nel computo è salvato solo il disegno convertito per la visualizzazione.
Il file è riscritto dal programma: controllalo nel tuo CAD prima di consegnarlo, e se un DWG desse problemi
usa il DXF.

## 4. Prezzari

Nessun prezzario è incluso: ognuno importa i propri.

1. Pannello di destra › **Prezzario › Importa un prezzario…** (o il pulsante **Prezzari…**).
2. Scegli il file:
   - **Excel o CSV** con codice, descrizione, unità di misura e prezzo: ComputoTecnico propone le
     colonne e ti fa vedere un'anteprima, tu confermi o correggi;
   - **XML DEI** (i file `…_voci.xml`);
   - **database SQLite** `.db` con tabelle `prezzario`, `nodo`, `voce`;
   - **JSON** di un prezzario esportato da un'altra installazione di ComputoTecnico.
3. Cerca per parole (es. «massetto sabbia cemento»), clic su una voce per leggerla tutta e
   **Aggiungi** (o trascinala nel computo).

**Prezzari regionali dell'abbonamento.** Se hai la prova o l'abbonamento a ComputoTecnico online, collega
l'account (pulsante **Accedi all'account** in I miei computi o nel pannello Prezzario): i prezzari regionali
inclusi compaiono nell'elenco con «· regionale» e si usano come gli altri, anche dall'AI collegata.
Si scaricano la prima volta che li scegli e restano salvati sul computer: le volte dopo si aprono subito e
anche senza internet, e si riscaricano solo quando ne esce una versione nuova. Con **Esci** le copie si
cancellano. Il pannello parte da **Scegli un prezzario…** a ogni avvio del programma: nessun prezzario
si scarica finché non lo scegli.

I prezzari importati restano nella cartella dati del programma (menu **Aiuto › Apri la cartella dei
dati**). I prezzari commerciali sono protetti da diritti d'autore: usali secondo la tua licenza e non
condividerli.

## 5. Stampare: PDF ed Excel

**Esporta › PDF** o **Excel** apre l'**Anteprima di stampa**: vedi le pagine vere prima di salvare.

Con **Aspetto** a sinistra scegli:

- **colori** (cinque combinazioni pronte o i tuoi), righe alternate;
- **caratteri** del PDF e dell'Excel e dimensione del testo; puoi caricare un tuo carattere `.ttf`;
- **pagina** verticale od orizzontale e margini;
- **logo** (PNG o JPG), **intestazione** e **piè di pagina**;
- **cosa stampare**: copertina, righe di misura, riepilogo, quadro per impresa, SAL.

L'aspetto resta salvato nel computo. **Usa come predefinito** lo applica anche ai computi che non
ne hanno uno proprio.

Nell'Excel quantità, importi e totali sono **formule**. Il file Excel si può riaprire in
ComputoTecnico (**Apri…**) senza perdere nulla.

## 6. Collegare la tua AI

ComputoTecnico non contiene un'intelligenza artificiale e non manda i tuoi dati a nessuno. Se usi già
un'AI sul computer, puoi collegarla: legge il computo aperto e lo modifica con gli stessi comandi
che useresti tu (aggiungere voci e misure, cercare nei prezzari, cambiare l'aspetto della stampa…).
Le modifiche si vedono subito e si annullano con **Ctrl+Z** (⌘Z sul Mac). Il salvataggio resta a te.

### Come funziona: dove si scrive

In ComputoTecnico **non c'è una chat**. Scrivi nella chat della tua app di AI (per esempio Claude
Desktop), come faresti per qualsiasi altra domanda. L'AI, grazie al collegamento MCP, usa gli
strumenti di ComputoTecnico e le modifiche compaiono nel programma, sul computo aperto.

```
Tu scrivi in Claude  ──►  Claude usa gli strumenti di ComputoTecnico  ──►  il computo si aggiorna a schermo
```

- **Programma desktop** (questa guida): ComputoTecnico deve essere **aperto**, con il computo su cui
  lavorare. L'AI lavora proprio su quello che vedi.
- **Versione online** ([app.studiotecnico.ai](https://app.studiotecnico.ai), in abbonamento): l'AI
  lavora sui computi salvati nel tuo account, anche **a programma chiuso** e anche dall'app di Claude
  sul telefono. Le istruzioni per collegarla sono nella pagina **Collega** dell'app.
- L'AI la paghi tu, con il tuo abbonamento (per esempio a Claude): ComputoTecnico non ha costi di AI.

> **E DDScomputo?** È la versione di prova nata come *artifact* dentro claude.ai: lì la chat è
> **dentro** il programma, perché la pagina gira già all'interno di Claude. ComputoTecnico invece è un
> programma a sé, quindi la chat resta nell'app di Claude e il collegamento passa da MCP.

### Con Claude Desktop

1. Installa Claude Desktop da [claude.ai/download](https://claude.ai/download) e accedi.
2. In ComputoTecnico premi **Collega AI › Configura Claude Desktop**.
3. Chiudi del tutto Claude Desktop (non solo la finestra: icona vicino all'orologio › Esci, oppure
   sul Mac menu Claude › Esci) e riaprilo.
4. Apri una **nuova chat** in Claude e, come prima richiesta, scrivi: «Ricollegati a ComputoTecnico
   desktop, il programma aperto su questo computer: elenca gli strumenti che hai e dimmi quale computo è
   aperto». (La frase si copia dalla finestra **Collega AI**.) Claude si collega al programma, carica
   l'elenco degli strumenti e ti chiede il permesso di usarli: puoi consentirlo una volta o sempre.
5. Poi chiedi quello che ti serve, per esempio:
   - «Apri il computo Rossi e dimmi quali voci non hanno prezzo»
   - «Aggiungi il massetto di 6 cm per 120 m² nei SOTTOFONDI E MASSETTI, cercandolo nel prezzario»
   - «Metti l'intestazione dello studio e usa la combinazione di colori bordeaux per la stampa»

**Se avevi già collegato ComputoTecnico, o il programma si è appena aggiornato**, premi **Collega AI ›
Configura di nuovo**, riavvia Claude e ripeti la frase del punto 4 in una nuova chat: le versioni nuove
possono avere strumenti nuovi, e Claude li vede (e chiede il permesso) solo dopo essersi ricollegato.

In Claude il programma compare come **computotecnico-desktop**. Se usi anche la versione online c'è
anche il connettore «ComputoTecnico»: vedi *Problemi frequenti* per non confonderli.

### L'AI misura sul disegno

Se nel pannello **Disegno** hai aperto un DWG o DXF, l'AI collegata può leggerlo: layer, blocchi,
scritte (per esempio i nomi dei locali) e le misure di ogni elemento. Può quindi creare o completare il
computo partendo dal disegno, per esempio:

- «Guarda la pianta aperta e dimmi quali layer e blocchi ci sono»
- «Metti nella voce del pavimento l'area di ogni locale del layer LOCALI, una riga per locale»
- «Conta le prese (blocco PRESA_10A) e mettile nella voce dell'impianto elettrico»
- «Per l'intonaco usa il perimetro dei locali per un'altezza di 2,70 m»

Le righe inserite così sono **collegate al disegno**, come quelle che misuri tu con il mouse
(simbolo del disegno accanto alla voce). Se il progetto cambia, apri il pannello Disegno e premi
**Aggiorna versione** scegliendo il DWG modificato: le quantità si ricalcolano da sole (un locale con
un vertice spostato cambia area, un nuovo blocco su quel layer viene contato). Le righe che puntano a
elementi non più presenti vengono segnate con «DWG ⚠».

**Aprire il disegno.** Nel programma desktop puoi anche far aprire il file a Claude, indicando dove
si trova: «Apri C:\Progetti\Rossi\pianta.dwg e misura i locali», oppure «Guarda quali DWG ci sono in
C:\Progetti\Rossi». Serve il percorso sul disco: un file trascinato nella chat di Claude non arriva a
ComputoTecnico. Allo stesso modo, «Aggiorna il disegno con C:\Progetti\Rossi\pianta-rev2.dwg» carica
la nuova versione e ricalcola le righe collegate. Nella **versione
online** il disegno, una volta aperto nel pannello Disegno, resta salvato nel tuo account insieme al
computo (in forma già convertita, visibile solo a te): l'AI lo può misurare anche a programma chiuso.
Online il DWG va caricato da te nel pannello Disegno (il server non sa leggere i DWG); i disegni aperti
prima di questa novità vanno riaperti una volta.

La prima volta Claude chiede il permesso di usare gli strumenti di ComputoTecnico.

### Note sul disegno per guidare l'AI

Con lo strumento **Nota** del pannello Disegno indichi all'AI dove e cosa fare:

- **clic** su un punto o su un elemento: nota puntuale (es. «qui il pavimento è in gres»);
- **trascina un riquadro** su una zona, per esempio una facciata in un prospetto: gli angoli si
  agganciano ai vertici del disegno (Alt per disattivare). Scrivi per esempio «cappotto su questa
  facciata, aperture a dedurre»;
- con degli elementi selezionati, **Nota per l'AI su questi elementi**.

Le note compaiono come segnaposto numerati (rossi da fare, verdi fatte) e nell'elenco **Note**, dove
puoi andare alla nota, modificarla, segnarla fatta o eliminarla. Si salvano nel computo insieme al
disegno e restano anche quando carichi una nuova versione del DWG.

Poi in chat: «guarda le note sul disegno». L'AI riceve per ogni nota il testo e, per un riquadro,
base × altezza in metri, gli elementi contenuti per layer, le figure chiuse con la loro area (es. le
aperture), i blocchi contati, le quote e i testi; per un punto, il locale che lo contiene e le scritte
vicine. Cerca le voci nel prezzario, inserisce le righe collegate al disegno (il riquadro stesso come
superficie, le aperture a dedurre), ti dice cosa ha misurato e segna la nota come fatta, con l'esito.

### Tutto quello che l'AI può fare

Gli strumenti che ComputoTecnico mette a disposizione dell'AI collegata. Non serve chiamarli per nome:
chiedi quello che ti serve a parole e l'AI sceglie lo strumento giusto.

| Cosa | Strumenti | Esempio di richiesta |
|---|---|---|
| **Aprire o creare un computo** | `elenca_computi`, `crea_computo`, `apri_computo` (desktop) | «Apri il computo Rossi» · «Crea un computo nuovo per la villetta Bianchi» |
| **Leggere il computo** | `leggi_computo`, `leggi_voce` | «Quali voci non hanno prezzo?» · «Riassumi il computo per categoria» |
| **Scrivere e correggere le voci** | `aggiungi_voce`, `modifica_voce`, `elimina_voce` | «Sposta le voci di intonaco nella categoria INTONACI» |
| **Righe di misura** | `aggiungi_misure`, `modifica_misura`, `elimina_misura` | «Aggiungi le misure: 2 pareti 4,20 × 2,70 e una 3,10 × 2,70» |
| **Prezzari** | `cerca_prezzario`, `leggi_voce_prezzario`, `aggiungi_da_prezzario` | «Cerca nel prezzario del Veneto il massetto di 6 cm e inseriscilo» |
| **Categorie e imprese** | `gestisci_elenco` | «Aggiungi la categoria IMPIANTI e l'impresa Bianchi srl» |
| **Aspetto della stampa** | `imposta_aspetto` | «Stampa in orizzontale, colori bordeaux, senza righe di misura» |
| **Aprire un disegno** (desktop) | `apri_disegno` | «Apri C:\Progetti\Rossi\pianta.dwg» |
| **Leggere e misurare il disegno** | `leggi_disegno`, `misura_disegno` | «Quali layer ci sono?» · «Elenca i locali con la superficie» |
| **Misure collegate al disegno** | `aggiungi_misure_da_disegno` | «Metti l'area di ogni locale nella voce del pavimento» |

Ogni modifica si vede subito nel programma e si annulla con **Ctrl+Z**. Prezzi e codici arrivano
solo dai prezzari: se una voce non c'è, l'AI lo dice invece di inventarla.

### Con altre app (Cursor, VS Code, LM Studio, …)

In **Collega AI** trovi la configurazione da copiare (comando, argomenti e variabili) per qualsiasi
app che supporta i server MCP locali.

Se reinstalli ComputoTecnico in un'altra cartella, ripeti la configurazione.

### Da riga di comando (per script e altri agenti)

Il comando `computotecnico` usa **gli stessi strumenti** dell'AI direttamente sui file
`.computo.json`, senza aprire il programma. Serve per automatizzare lavori ripetitivi o per agenti
che lavorano nel terminale (Claude Code, Codex, script). Le risposte sono le stesse in JSON.

```bash
computotecnico elenca                                      # gli strumenti disponibili
computotecnico schema aggiungi_voce                        # i parametri di uno strumento
computotecnico nuovo villa.computo.json --oggetto "Villa Bianchi" --comune Trento
computotecnico leggi_computo villa.computo.json
computotecnico cerca_prezzario villa.computo.json --testo "massetto sabbia cemento"
computotecnico aggiungi_da_prezzario villa.computo.json --codice A.01.001 --cat "SOTTOFONDI E MASSETTI"
computotecnico apri_disegno villa.computo.json --percorso pianta.dwg
computotecnico aggiungi_misure_da_disegno villa.computo.json --voce v1 --grandezza area --layer PAVIMENTI
computotecnico leggi_note_disegno villa.computo.json
```

- I parametri si passano come `--nome valore` oppure tutti insieme con `--json '{…}'`.
- `--prova` esegue senza salvare: utile per vedere cosa succederebbe.
- I prezzari sono quelli importati nel programma su questo computer (anche i regionali già
  scaricati); con `--prezzari <cartella>` se ne usa un'altra. `computotecnico prezzari` li elenca.
- Il file si riapre nel programma con tutto: voci, disegni, note e misure collegate. Non modificare
  lo stesso computo nello stesso momento dal programma e dalla riga di comando.

Per ora il comando si installa dal codice sorgente (serve Node.js 18 o successivo):
`npm install`, `npm run cli`, `npm link`.

---

## Problemi frequenti

**L'AI dice che ComputoTecnico non è aperto.** Avvia ComputoTecnico e apri un computo, poi ripeti la
richiesta.

**Claude lavora sulla versione online invece che sul programma.** Se usi anche ComputoTecnico online, in
Claude ci sono due connettori: «ComputoTecnico» (online, i computi dell'account) e «computotecnico-desktop»
(il programma su questo computer). Nella richiesta di' esplicitamente «nel programma sul computer» (o
«desktop»), oppure spegni il connettore online per quella chat (pulsante **+** › Connettori). Con le
versioni fino alla 0.1.2 premi una volta **Collega AI › Configura di nuovo** e riavvia Claude.

**Nel programma non c'è un computo aperto.** Non serve aprirlo prima: Claude può elencare i tuoi computi,
aprirne uno («apri il computo Rossi») o crearne uno nuovo; alla fine lo salvi tu.

**Claude non vede gli strumenti di ComputoTecnico.** Controlla di aver chiuso del tutto Claude Desktop
dopo la configurazione. In Claude: Impostazioni › Sviluppatore deve comparire «computotecnico-desktop».
Su Windows, con la 0.1.4 e precedenti, la configurazione automatica può non arrivare alla versione di Claude
installata dal suo installatore attuale (che tiene la configurazione in un'altra cartella): aggiorna
ComputoTecnico e premi **Collega AI › Configura di nuovo**. In alternativa, a mano: in Claude
**Impostazioni › Sviluppatore › Modifica configurazione**, apri il file indicato e incolla dentro
`"mcpServers"` la voce mostrata in **Collega AI**, riquadro «Altre app con supporto MCP» (pulsante **Copia la
configurazione**); poi chiudi del tutto Claude e
riaprilo.

**Un DWG non si apre.** Il programma prova da solo con un secondo lettore («Provo con il lettore di
riserva…»). Se non basta, salvalo da CAD in una versione precedente (es. AutoCAD 2013) o in DXF.

**Dove sono i miei dati?** I computi sono i file `.computo.json` che salvi tu. Prezzari e impostazioni
sono nella cartella dati (menu **Aiuto › Apri la cartella dei dati**).

Per segnalare un problema o proporre un miglioramento:
[github.com/StudioTecnicoAi/ComputoTecnico/issues](https://github.com/StudioTecnicoAi/ComputoTecnico/issues).
