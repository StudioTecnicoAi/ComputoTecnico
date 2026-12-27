// Novità di ComputoTecnico, versione per versione: il riquadro compare una volta dopo l'aggiornamento e si riapre dalla guida.
// A ogni versione nuova aggiungi in cima le sue voci (il test controlla che ci siano): poche, su cosa cambia per chi lo usa.
// Formato in novita/novita.js; solo: "desktop" o "online" per le voci che riguardano una sola versione.
export default [
  { versione: "0.1.14", data: "2026-12-27", voci: [
    { solo: "desktop", titolo: "Introduzione guidata nel programma", capitolo: "primo-computo", testo: "Cinque passaggi su un computo di esempio con dati inventati: voci e misure, prezzario, disegno, stampa. La apri in fondo a «I miei computi» con «Rivedi l'introduzione»." },
    { titolo: "Le novità dopo ogni aggiornamento", testo: "Dopo un aggiornamento questo riquadro ti dice che cosa è cambiato, una volta sola. Lo riapri quando vuoi da «Guida», tasto «Novità»." },
  ] },
  { versione: "0.1.13", data: "2026-12-26", voci: [
    { solo: "desktop", titolo: "Il lavoro non salvato si riprende al suo posto", capitolo: "primo-computo", testo: "Se il programma si chiude prima del salvataggio, «Riprendi» riapre quel computo e non tocca più il file che apri dopo." },
    { titolo: "Misure e prezzi scritti all'italiana", capitolo: "voci", testo: "«1.250,50» e «€ 14,50» si leggono. Una misura che non si capisce resta fuori dal totale ed è segnalata, invece di valere 1." },
    { titolo: "Le modifiche fatte in Excel tornano nel computo", capitolo: "stampa", testo: "L'Excel ha le formule anche nelle quantità e in copertina. Quando lo riapri in ComputoTecnico, le modifiche sono riportate ed elencate." },
  ] },
  { versione: "0.1.12", data: "2026-12-17", voci: [
    { titolo: "Disegno e prezzario sul secondo schermo", capitolo: "due-schermi", testo: "Con «Finestra separata» il disegno e il prezzario vanno in una finestra loro, collegata al computo." },
  ] },
];
