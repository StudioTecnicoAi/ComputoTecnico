// Guida d'uso di ComputoTecnico: si apre con il tasto «Guida» (o F1, o menu Aiuto › Guida di ComputoTecnico) ed è la
// stessa pagina di studiotecnico.ai/guide/computotecnico. Da qui si genera anche docs/GUIDA.md (npm run guida).
// Formato in app/src/guida/guida.js (copia di studiotecnico-comune). Il sito copia questo file così com'è in
// src/lib/guide/computotecnico.js: se lo cambi, aggiorna anche lì. Scrivere solo quello che il programma fa davvero.
// Capitoli con solo: "desktop" non compaiono nella versione online. Le immagini le mostrano solo il sito e GUIDA.md.

export default {
  app: "ComputoTecnico",
  versione: "0.1.14",
  aggiornata: "2026-12-27",
  sito: "https://studiotecnico.ai/guide/computotecnico",
  introduzione:
    "Come si fa un computo metrico estimativo con ComputoTecnico: voci e righe di misura, misure prese dal DWG o DXF, prezzari, SAL, stampa in PDF ed Excel e collegamento alla tua AI.",
  capitoli: [
    {
      id: "cosa-fa",
      titolo: "Cosa fa il programma",
      riassunto: "Computi metrici estimativi con le misure prese dai disegni DWG e DXF.",
      blocchi: [
        "ComputoTecnico serve a fare **computi metrici estimativi**, prendendo le misure direttamente dai **disegni DWG e DXF**, con i **prezzari** che scegli tu e, se vuoi, con l'aiuto della **tua AI** (Claude o un'altra app compatibile).",
        "Senza account è **gratuito**, con fino a **5 computi salvati** su questo computer. Con l'abbonamento (piani e prezzi su studiotecnico.ai/prezzi) i computi sono illimitati e sincronizzati con l'account, e hai i **prezzari regionali** già pronti, l'assistenza e le novità in anteprima.",
        "Tutto resta sul tuo computer: computi, disegni e prezzari non vengono inviati a nessuno. L'unica eccezione è se scegli di collegare il tuo account online (capitolo «Il tuo account online»).",
        { immagine: "computo-sal", alt: "Un computo aperto in ComputoTecnico, con le voci, le righe di misura e un SAL" },
      ],
    },
    {
      id: "installazione",
      titolo: "Installazione e aggiornamenti",
      solo: "desktop",
      riassunto: "Windows, Mac e Linux.",
      blocchi: [
        "Scarica l'ultima versione da studiotecnico.ai/computotecnico.",
        { h: "Windows" },
        {
          passi: [
            "Scarica il file .exe e aprilo.",
            "Windows potrebbe mostrare «Windows ha protetto il PC»: il programma non è ancora firmato con un certificato a pagamento. Fai clic su Ulteriori informazioni › Esegui comunque.",
            "Segui l'installazione: puoi scegliere la cartella. Alla fine trovi ComputoTecnico nel menu Start e sul desktop.",
          ],
        },
        { h: "Mac" },
        {
          passi: [
            "Scarica il .dmg adatto al tuo Mac: arm64 per i Mac con chip Apple (M1, M2, M3, M4…), x64 per i Mac con processore Intel. Non sai quale hai? Menu Apple › Informazioni su questo Mac, alla voce «Chip» o «Processore».",
            "Apri il .dmg e trascina ComputoTecnico nella cartella Applicazioni.",
            "La prima volta macOS dice che lo sviluppatore non è identificato. Apri Impostazioni di Sistema › Privacy e sicurezza, scorri in basso e fai clic su Apri comunque accanto a ComputoTecnico. Sulle versioni meno recenti: tasto destro sull'app › Apri › Apri.",
            "Se macOS dice che l'app «è danneggiata», apri il Terminale, scrivi il comando qui sotto e riapri l'app. Succede solo con app scaricate e non firmate; non è un problema del file.",
          ],
        },
        { codice: "xattr -cr /Applications/ComputoTecnico.app" },
        { h: "Linux" },
        "Scarica il file .AppImage, rendilo eseguibile (tasto destro › Proprietà › Permessi, oppure il comando qui sotto) e aprilo.",
        { codice: "chmod +x ComputoTecnico-*.AppImage" },
        { h: "Aggiornamenti" },
        "ComputoTecnico controlla da solo, una volta al giorno all'avvio, se c'è una versione nuova e te la propone: la scarica e la installa quando confermi, dopo aver chiuso il computo aperto (prima ti chiede se salvarlo). Per controllare subito: «Verifica aggiornamenti» in fondo a «I miei computi», accanto al numero di versione, oppure menu Aiuto › «Verifica aggiornamenti…». Non serve disinstallare la versione precedente.",
        "Dopo un aggiornamento il riquadro **Novità** dice che cosa è cambiato, una volta sola. Lo riapri dalla guida del programma, in alto, con **«Novità»**.",
      ],
    },
    {
      id: "primo-computo",
      titolo: "Il primo computo",
      riassunto: "I miei computi, dati iniziali, voci, salvataggio.",
      blocchi: [
        "All'avvio ComputoTecnico mostra **«I miei computi»**: l'elenco dei computi che hai aperto o salvato. Da qui li apri con un clic, li scarichi (una copia del file oppure l'Excel) o li elimini (sul desktop il file va nel cestino del computer, quindi si può recuperare). Se un file è stato spostato o cancellato, compare come «file non trovato» e puoi toglierlo dall'elenco.",
        {
          passi: [
            "**«Nuovo computo»** crea un computo vuoto e si apre sulla scheda **«Dati computo»**: oggetto, committente, comune, data, tecnico, codice pratica. Vanno in copertina e nelle intestazioni di PDF ed Excel. Qui trovi anche super categorie, categorie, sottocategorie e imprese (capitolo «Categorie, imprese e quadro economico»).",
            "Passa alla scheda **«Voci»** e usa «+ Nuova voce». Clic su una voce per aprire le righe di misura.",
            "**«Salva»**: sul desktop la prima volta chiede dove. Il computo è un file .computo.json che puoi copiare, mettere in una cartella condivisa o mandare a un collega.",
            "**«Chiudi»** torna a «I miei computi»; se ci sono modifiche non salvate, prima ti chiede se salvarle.",
          ],
        },
        "Se il programma si chiude prima del salvataggio, alla riapertura ti propone di **«Riprendi»** il lavoro non salvato.",
        "In alto scegli cosa vedere: «Computo», «Computo + disegno/prezzario» (affiancati) o «Disegno/prezzario».",
        "Al primo avvio, se non hai ancora computi, un'introduzione in 5 passaggi mostra le funzioni principali su un computo di esempio con dati inventati. Nel programma l'esempio non si salva finché non premi «Salva»; online è un computo dell'account, da togliere alla fine o quando vuoi. La rivedi in fondo a «I miei computi» con **«Rivedi l'introduzione»**.",
      ],
    },
    {
      id: "voci",
      titolo: "Voci e righe di misura",
      riassunto: "Par.ug., lung., larg., H/peso, espressioni e «vedi voce».",
      blocchi: [
        "Ogni voce ha le sue righe di misura con designazione, parti uguali, lunghezza, larghezza e altezza o peso; la quantità si calcola da sola.",
        {
          elenco: [
            "Nelle celle puoi scrivere anche espressioni come 2,5+3,40.",
            "Una misura che non si legge (per esempio delle lettere, oppure 1.250, che può essere 1250 o 1,25) diventa rossa e la riga resta fuori dal totale finché non la correggi.",
            "La colonna «Vedi voce» richiama la quantità di una voce precedente.",
            "Le voci si spostano trascinandole.",
            "Ctrl+Z annulla e Ctrl+Y ripete (⌘Z e ⌘⇧Z sul Mac).",
          ],
        },
        "Le righe prese dal disegno hanno accanto il simbolo DWG: sono collegate agli elementi del disegno (capitolo «Misure dal disegno»).",
      ],
    },
    {
      id: "categorie",
      titolo: "Categorie, imprese e quadro economico",
      riassunto: "I capitoli del computo e le imprese a cui sono affidati i lavori.",
      blocchi: [
        "Nella scheda «Dati computo» gestisci super categorie, categorie e sottocategorie: il computo nuovo ha già le più usate (impianto di cantiere, scavi, murature…). Le rinomini, le riordini, ne aggiungi di nuove: l'ordine è quello dei capitoli nel computo e nell'Excel.",
        "Nello stesso posto ci sono le **imprese**, con la loro attività: servono per il quadro economico per impresa.",
        {
          elenco: [
            "«Quadro economico»: aggiunge la colonna IMPRESA nei capitoli dell'Excel e il foglio «Quadro Economico» per impresa.",
            "Tipo: estimativo (con prezzi) o metrico (solo quantità).",
            "«Nome dei file esportati» e «Titolo dei lavori» per PDF ed Excel.",
          ],
        },
      ],
    },
    {
      id: "sal",
      titolo: "SAL",
      riassunto: "Quantità eseguite per voce, avanzamento per capitolo e per impresa.",
      blocchi: [
        {
          passi: [
            "Con **«+ Nuovo SAL»** crei uno stato di avanzamento con la data di oggi (la data si cambia).",
            "Scegli il SAL da vedere: nelle voci compaiono le sue colonne, dove inserisci le quantità eseguite, progressive, come nelle colonne SAL dell'Excel.",
            "Per una riga eseguita per intero c'è il tasto che copia le misure del computo nel SAL; per tutta la voce, «voce eseguita per intero».",
          ],
        },
        "Il quadro mostra per ogni capitolo e per impresa l'importo, l'eseguito, il residuo e la percentuale.",
        "«elimina SAL» toglie l'ultimo SAL con tutte le sue quantità, dopo una conferma.",
      ],
    },
    {
      id: "disegno",
      titolo: "Misure dal disegno",
      riassunto: "Lunghezze, aree e conteggi presi dal DWG o DXF, collegati alle voci.",
      blocchi: [
        {
          passi: [
            "Pannello di destra › «Disegno» › «Apri DWG / DXF» (AutoCAD 2000 – 2018 e successivi), oppure trascina il file sul pannello.",
            "Clic su una voce del computo per renderla **attiva**.",
            "Scegli lo strumento (**Lunghezza**, **Area**, **Conteggio**) e seleziona le entità sul disegno, oppure disegna a mano. Le misure diventano righe della voce attiva, collegate al disegno.",
            "Se il disegno cambia, riaprilo: le righe collegate si ricalcolano e quelle i cui elementi non esistono più vengono segnalate con «DWG ⚠».",
          ],
        },
        "Appena apri un DWG, il riquadro **«Scala del disegno»** chiede in che unità è disegnato: propone quella dedotta da quote e superfici (o dichiarata nel file) e mostra l'ingombro in metri, per controllo. Conferma, oppure usa «Calibra con una distanza nota». Puoi cambiarla dopo in «Unità disegno», in basso. Se il disegno non è in scala, usa «Calibra scala» su una quota nota.",
        { h: "Disegnare a mano" },
        "Il punto si aggancia a estremi, intersezioni, punti medi e linee del disegno, e ai vertici della misura stessa (il nome dell'aggancio compare accanto al cursore; Alt lo disattiva). Tenendo Maiusc il tratto resta orizzontale o verticale (orto). Mentre disegni vedi la misura totale e la lunghezza del tratto in corso. Per chiudere la misura: tasto destro (trascinato sposta la vista), doppio clic o Invio.",
        { h: "Correggere una misura" },
        "Dopo averla chiusa, trascina un vertice per spostarlo, trascina il + a metà di un lato per aggiungere un vertice, e togline uno con doppio clic, tasto destro o Canc. Per un lato curvo (muro ad arco, bovindo) fai clic con il tasto destro sul +: il lato diventa un arco, e trascinando la sua maniglia ne cambi la curvatura (un altro clic destro lo raddrizza). Anche Ctrl mentre trascini il + curva il lato. Lunghezze e aree tengono conto dell'arco.",
        "Per una riga già inserita, clic su ✎ accanto a DWG nella riga: la forma si riapre sul disegno, la correggi e confermi con «Aggiorna la riga».",
        { immagine: "disegno-selezione", alt: "Pannello Disegno con una pianta aperta e alcune entità selezionate per la misura" },
        { immagine: "conteggio", alt: "Conteggio dei blocchi su una pianta" },
      ],
    },
    {
      id: "disegnare-dwg",
      titolo: "Disegnare sul DWG e scaricarlo",
      riassunto: "Linee e polilinee tue, sui layer che scegli.",
      blocchi: [
        "Con **Linea** ogni due clic nasce una linea, e si continua dall'ultimo punto; con **Polilinea** fai clic sui vertici e finisci con tasto destro, doppio clic o Invio (finendo sul primo vertice la polilinea si chiude). Aggancio e orto funzionano come nelle misure. Gli elementi disegnati sono arancioni e si salvano nel computo insieme al disegno (Ctrl+Z li annulla). Con **Seleziona** fai clic su uno di essi per spostarne i vertici, aggiungerne, farne archi, cancellarlo (Canc) o usarlo come misura.",
        "**Layer.** Con Linea o Polilinea attive, sotto il disegno scegli «Disegna sul layer»: uno dei layer del DWG (l'elemento prende il suo colore e si nasconde con lui) oppure uno nuovo («Nuovo layer…», arancione nel programma). Se non scegli nulla si usa COMPUTOTECNICO. Il layer di un elemento già disegnato si cambia selezionandolo.",
        "**Scaricare il disegno.** «Scarica DWG» (o DXF) salva il file originale con in più i tuoi elementi, ognuno sul suo layer. Se il disegno non è stato aperto in questa sessione, il programma ti chiede di scegliere di nuovo il file originale: nel computo è salvato solo il disegno convertito per la visualizzazione.",
        { nota: "Il file è riscritto dal programma: controllalo nel tuo CAD prima di consegnarlo, e se un DWG desse problemi usa il DXF." },
      ],
    },
    {
      id: "due-schermi",
      titolo: "Due schermi: disegno in una finestra separata",
      riassunto: "Il computo su uno schermo, il disegno e il prezzario sull'altro.",
      blocchi: [
        "Sopra il pannello di destra, accanto a «Disegno» e «Prezzario», c'è il tasto **«Finestra separata»**: disegno e prezzario si spostano in una finestra loro, che puoi portare sull'altro schermo. Nel programma per computer, se hai due schermi, la finestra si apre già sul secondo e a tutto schermo.",
        "Le due finestre lavorano sullo stesso computo: fai clic su una voce nella finestra principale e misura nell'altra, le righe compaiono subito nella voce attiva. Ctrl+S, Ctrl+Z e F1 funzionano anche dalla finestra del disegno.",
        "Per rimettere tutto insieme chiudi la finestra del disegno, oppure premi «Riporta nella finestra principale» (o, in alto nella finestra principale, «Riporta qui disegno e prezzario»).",
        { nota: "Con la finestra separata non si possono trascinare le voci dal prezzario al computo: usa «Aggiungi in» (scegliendo il capitolo) o «Applica alla voce»." },
      ],
    },
    {
      id: "prezzari",
      titolo: "Prezzari",
      riassunto: "Importi i tuoi, oppure usi i regionali dell'abbonamento.",
      blocchi: [
        "Nessun prezzario è incluso nel programma: ognuno importa i propri.",
        {
          passi: [
            "Pannello di destra › «Prezzario» › «Importa un prezzario…».",
            "Scegli il file: Excel o CSV con codice, descrizione, unità di misura e prezzo (ComputoTecnico propone le colonne e mostra un'anteprima, tu confermi o correggi); XML DEI (i file …_voci.xml); database SQLite .db con tabelle prezzario, nodo, voce; JSON di un prezzario esportato da un'altra installazione di ComputoTecnico.",
            "Cerca per parole (per esempio «massetto sabbia cemento»), clic su una voce per leggerla tutta e «Aggiungi», oppure trascinala nel computo.",
          ],
        },
        { h: "Prezzari regionali dell'abbonamento" },
        "Con la prova o l'abbonamento, collega l'account: i prezzari regionali inclusi compaiono nell'elenco con «· regionale» e si usano come gli altri, anche dall'AI collegata. Si scaricano la prima volta che li scegli e restano salvati sul computer: le volte dopo si aprono subito e anche senza internet, e si riscaricano solo quando ne esce una versione nuova. Con «Esci» le copie si cancellano. Il pannello parte da «Scegli un prezzario…» a ogni avvio: nessun prezzario si scarica finché non lo scegli.",
        "I prezzari importati restano nella cartella dati del programma (menu Aiuto › Apri la cartella dei dati).",
        { nota: "I prezzari commerciali sono protetti da diritti d'autore: usali secondo la tua licenza e non condividerli." },
        { immagine: "prezzario", alt: "Pannello Prezzario con la ricerca di una voce" },
      ],
    },
    {
      id: "stampa",
      titolo: "Stampare: PDF ed Excel",
      riassunto: "Anteprima di stampa e aspetto personalizzabile.",
      blocchi: [
        "«Esporta» › PDF o Excel apre l'**Anteprima di stampa**: vedi le pagine vere prima di salvare. Con «Aspetto» a sinistra scegli:",
        {
          elenco: [
            "colori (cinque combinazioni pronte o i tuoi), righe alternate;",
            "caratteri del PDF e dell'Excel e dimensione del testo; puoi caricare un tuo carattere .ttf;",
            "pagina verticale od orizzontale e margini;",
            "logo (PNG o JPG), intestazione e piè di pagina;",
            "cosa stampare: copertina, righe di misura, riepilogo, quadro per impresa, SAL.",
          ],
        },
        "L'aspetto resta salvato nel computo. «Usa come predefinito» lo applica anche ai computi che non ne hanno uno proprio.",
        "Nell'Excel quantità, importi e totali sono formule. Il file Excel si riapre in ComputoTecnico: prezzi, misure e testi cambiati nel foglio «Computo» vengono riportati, e un riquadro elenca che cosa è cambiato e che cosa resta da controllare.",
        { immagine: "anteprima-stampa", alt: "Anteprima di stampa con il pannello Aspetto" },
      ],
    },
    {
      id: "account",
      titolo: "Il tuo account online",
      solo: "desktop",
      riassunto: "Facoltativo: computi nell'account e prezzari regionali.",
      blocchi: [
        "Se usi anche ComputoTecnico online (app.studiotecnico.ai, con la prova o l'abbonamento), puoi collegare il programma al tuo account. Senza account il programma resta gratuito, con fino a 5 computi salvati.",
        {
          passi: [
            "Premi «Accedi» in alto a destra (oppure «Accedi all'account» in «I miei computi»).",
            "Si apre il browser: accedi, se non l'hai già fatto, e premi «Collega il programma». Poi torna al programma. L'accesso resta memorizzato.",
          ],
        },
        "In alto a destra compaiono il tuo nome (un clic apre le impostazioni dell'account nel browser) e «Esci».",
        "Da quel momento «I miei computi» mostra due gruppi: **Su questo computer** (i file .computo.json) e **Nel tuo account** (i computi salvati online). Quelli dell'account li apri, li modifichi e il programma li salva direttamente lì, quindi li ritrovi anche nel browser. Se lo stesso computo è stato modificato nel frattempo altrove, il programma te lo dice e scegli tu se sovrascrivere.",
        "Con l'account collegato, «Salva» di un computo nuovo lo salva nell'account; per averne un file sul computer usa «Salva sul computer…». I computi aperti da un file restano su quel file. Per portare un file nell'account: «Scarica» › «Copia nel tuo account», sulla riga del computo; anche i disegni collegati vengono copiati.",
        "Per scollegare il programma: «Esci», in alto a destra. I computi restano nell'account.",
      ],
    },
    {
      id: "ai",
      titolo: "Collegare la tua AI",
      riassunto: "Claude Desktop o un'altra app MCP lavora sul computo aperto.",
      blocchi: [
        "ComputoTecnico non contiene un'intelligenza artificiale e non manda i tuoi dati a nessuno. Se usi già un'AI sul computer, puoi collegarla: legge il computo aperto e lo modifica con gli stessi comandi che useresti tu (aggiungere voci e misure, cercare nei prezzari, cambiare l'aspetto della stampa…). Le modifiche si vedono subito e si annullano con Ctrl+Z. Il salvataggio resta a te.",
        "In ComputoTecnico non c'è una chat: scrivi nella chat della tua app di AI (per esempio Claude Desktop) e l'AI usa gli strumenti di ComputoTecnico. Le modifiche compaiono nel programma.",
        {
          elenco: [
            "**Programma desktop**: ComputoTecnico deve essere aperto. L'AI lavora proprio su quello che vedi.",
            "**Versione online** (app.studiotecnico.ai, in abbonamento): l'AI lavora sui computi salvati nel tuo account, anche a programma chiuso e anche dall'app di Claude sul telefono. Le istruzioni sono nella pagina Collega dell'app.",
            "L'AI la paghi tu, con il tuo abbonamento (per esempio a Claude): ComputoTecnico non ha costi di AI.",
          ],
        },
        { h: "Con Claude Desktop" },
        {
          passi: [
            "Installa Claude Desktop da claude.ai/download e accedi.",
            "In ComputoTecnico premi «Collega AI» › «Configura Claude Desktop».",
            "Chiudi del tutto Claude Desktop (non solo la finestra: icona vicino all'orologio › Esci, oppure sul Mac menu Claude › Esci) e riaprilo.",
            "Apri una nuova chat in Claude e scrivi la frase che trovi nella finestra «Collega AI» (si copia da lì). Claude si collega al programma e ti chiede il permesso di usare gli strumenti: puoi consentirlo una volta o sempre.",
            "Poi chiedi quello che ti serve, per esempio «Apri il computo Rossi e dimmi quali voci non hanno prezzo» o «Aggiungi il massetto di 6 cm per 120 m² nei SOTTOFONDI E MASSETTI, cercandolo nel prezzario».",
          ],
        },
        "Se il programma si è appena aggiornato, premi «Collega AI» › «Configura di nuovo», riavvia Claude e ripeti la frase in una nuova chat: le versioni nuove possono avere strumenti nuovi.",
        "In Claude il programma compare come computotecnico-desktop. Se usi anche la versione online c'è anche il connettore «ComputoTecnico»: vedi «Problemi frequenti».",
        { h: "Cosa può fare l'AI" },
        {
          elenco: [
            "aprire, creare ed elencare i computi;",
            "leggere il computo e le voci (per esempio: quali voci non hanno prezzo?);",
            "aggiungere, modificare ed eliminare voci e righe di misura;",
            "cercare nei prezzari e inserire le voci trovate;",
            "gestire categorie e imprese;",
            "cambiare l'aspetto della stampa;",
            "aprire un disegno dal computer (solo desktop), leggerlo, misurarlo e inserire misure collegate al disegno.",
          ],
        },
        "Prezzi e codici arrivano solo dai prezzari: se una voce non c'è, l'AI lo dice invece di inventarla.",
        { h: "Con altre app" },
        "In «Collega AI» trovi la configurazione da copiare («Copia la configurazione») per qualsiasi app che supporta i server MCP locali (Cursor, VS Code, LM Studio…). Se reinstalli ComputoTecnico in un'altra cartella, ripeti la configurazione.",
      ],
    },
    {
      id: "ai-disegno",
      titolo: "L'AI sul disegno e le note",
      riassunto: "Misure dal DWG chieste a parole, e note sul disegno per guidare l'AI.",
      blocchi: [
        "Se nel pannello Disegno hai aperto un DWG o DXF, l'AI collegata può leggerlo: layer, blocchi, scritte (per esempio i nomi dei locali) e le misure di ogni elemento. Esempi:",
        {
          elenco: [
            "«Guarda la pianta aperta e dimmi quali layer e blocchi ci sono»",
            "«Metti nella voce del pavimento l'area di ogni locale del layer LOCALI, una riga per locale»",
            "«Conta le prese (blocco PRESA_10A) e mettile nella voce dell'impianto elettrico»",
            "«Per l'intonaco usa il perimetro dei locali per un'altezza di 2,70 m»",
          ],
        },
        "Le righe inserite così sono collegate al disegno, come quelle che misuri tu. Se il progetto cambia, nel pannello Disegno premi «Aggiorna versione» e scegli il DWG modificato: le quantità si ricalcolano.",
        "Nel programma desktop puoi far aprire il file a Claude indicando dove si trova, per esempio «Apri C:\\Progetti\\Rossi\\pianta.dwg e misura i locali». Serve il percorso sul disco: un file trascinato nella chat di Claude non arriva a ComputoTecnico. Nella versione online il disegno aperto nel pannello Disegno resta salvato nell'account insieme al computo: l'AI lo può misurare anche a programma chiuso.",
        { h: "Note sul disegno" },
        "Con lo strumento **Nota** del pannello Disegno indichi all'AI dove e cosa fare:",
        {
          elenco: [
            "clic su un punto o su un elemento: nota puntuale (per esempio «qui il pavimento è in gres»);",
            "trascina un riquadro su una zona, per esempio una facciata in un prospetto (gli angoli si agganciano ai vertici; Alt per disattivare), e scrivi per esempio «cappotto su questa facciata, aperture a dedurre»;",
            "con degli elementi selezionati, il link «Nota per l'AI su questi elementi» (o «… su questo elemento»).",
          ],
        },
        "Le note compaiono come segnaposto numerati (rossi da fare, verdi fatte) e nell'elenco «Note», dove le apri, modifichi, segni fatte o elimini. Si salvano nel computo e restano anche quando carichi una nuova versione del DWG. Poi in chat: «guarda le note sul disegno».",
      ],
    },
    {
      id: "riga-di-comando",
      titolo: "Da riga di comando",
      solo: "desktop",
      riassunto: "Gli stessi strumenti dell'AI sui file .computo.json, per script e altri agenti.",
      blocchi: [
        "Il comando computotecnico usa gli stessi strumenti dell'AI direttamente sui file .computo.json, senza aprire il programma. Le risposte sono in JSON.",
        {
          codice: [
            "computotecnico elenca                                      # gli strumenti disponibili",
            "computotecnico schema aggiungi_voce                        # i parametri di uno strumento",
            'computotecnico nuovo villa.computo.json --oggetto "Villa Bianchi" --comune Trento',
            "computotecnico leggi_computo villa.computo.json",
            'computotecnico cerca_prezzario villa.computo.json --testo "massetto sabbia cemento"',
            "computotecnico apri_disegno villa.computo.json --percorso pianta.dwg",
            "computotecnico aggiungi_misure_da_disegno villa.computo.json --voce v1 --grandezza area --layer PAVIMENTI",
          ].join("\n"),
        },
        {
          elenco: [
            "I parametri si passano come --nome valore oppure tutti insieme con --json '{…}'.",
            "--prova esegue senza salvare.",
            "I prezzari sono quelli importati nel programma su questo computer; con --prezzari <cartella> se ne usa un'altra. computotecnico prezzari li elenca.",
            "Non modificare lo stesso computo nello stesso momento dal programma e dalla riga di comando.",
          ],
        },
        "Per ora il comando si installa dal codice sorgente (serve Node.js 18 o successivo): npm install, npm run cli, npm link.",
      ],
    },
    {
      id: "problemi",
      titolo: "Problemi frequenti",
      blocchi: [
        { h: "L'AI dice che ComputoTecnico non è aperto" },
        "Avvia ComputoTecnico e apri un computo, poi ripeti la richiesta. Non serve aprirlo prima: Claude può anche elencare i tuoi computi, aprirne uno o crearne uno nuovo; alla fine lo salvi tu.",
        { h: "Claude lavora sulla versione online invece che sul programma" },
        "Se usi anche ComputoTecnico online, in Claude ci sono due connettori: «ComputoTecnico» (online, i computi dell'account) e computotecnico-desktop (il programma su questo computer). Nella richiesta di' «nel programma sul computer», oppure spegni il connettore online per quella chat (pulsante + › Connettori).",
        { h: "Claude non vede gli strumenti di ComputoTecnico" },
        "Controlla di aver chiuso del tutto Claude Desktop dopo la configurazione. In Claude, Impostazioni › Sviluppatore deve mostrare computotecnico-desktop. Se non c'è, aggiorna ComputoTecnico e premi «Collega AI» › «Configura di nuovo». In alternativa, a mano: in Claude Impostazioni › Sviluppatore › Modifica configurazione, apri il file indicato e incolla dentro «mcpServers» la voce mostrata in «Collega AI» («Copia la configurazione»); poi chiudi del tutto Claude e riaprilo.",
        { h: "Un DWG non si apre" },
        "Il programma prova da solo con un secondo lettore («Provo con il lettore di riserva…»). Se non basta, salvalo dal CAD in una versione precedente (per esempio AutoCAD 2013) o in DXF.",
        { h: "Dove sono i miei dati?" },
        "I computi sono i file .computo.json che salvi tu. Prezzari e impostazioni sono nella cartella dati (menu Aiuto › Apri la cartella dei dati).",
        "Per proporre un miglioramento o segnalare un problema usa il tasto «Suggerimenti» in alto.",
      ],
    },
  ],
};
