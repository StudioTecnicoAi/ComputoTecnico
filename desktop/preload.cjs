// Ponte sicuro tra la pagina dell'app e Electron: solo queste funzioni sono visibili alla pagina.
const { contextBridge, ipcRenderer } = require("electron");

const ascolta = (canale, fn) => {
  const h = (_e, x) => fn(x);
  ipcRenderer.on(canale, h);
  return () => ipcRenderer.removeListener(canale, h);
};

contextBridge.exposeInMainWorld("ctDesktop", {
  piattaforma: process.platform,
  salvaComputo: (x) => ipcRenderer.invoke("salva-computo", x),
  apriComputo: () => ipcRenderer.invoke("apri-computo"),
  salvaCopia: (nome, dati) => ipcRenderer.invoke("salva-copia", nome, dati),
  apriCartella: (p) => ipcRenderer.invoke("apri-cartella", p),
  leggiDisegno: (percorso) => ipcRenderer.invoke("disegno-leggi", percorso),
  versione: () => ipcRenderer.invoke("versione"),
  verificaAggiornamenti: () => ipcRenderer.invoke("aggiornamenti-verifica"),
  // avanzamento dell'aggiornamento: { fase: "scarico"|"installo"|"riavvio"|"fine", versione, fatto, totale }
  onAggiornamento: (fn) => ascolta("aggiornamento", fn),
  // account di app.studiotecnico.ai: ogni funzione risponde { ok, dati } oppure { ok:false, errore, codice }
  account: {
    stato: () => ipcRenderer.invoke("account-stato"),
    accedi: () => ipcRenderer.invoke("account-accedi"),
    esci: () => ipcRenderer.invoke("account-esci"),
    richiesta: (metodo, percorso, corpo) => ipcRenderer.invoke("account-richiesta", metodo, percorso, corpo),
    disegno: (id) => ipcRenderer.invoke("account-disegno", id),
    caricaDisegno: (modello) => ipcRenderer.invoke("account-carica-disegno", modello),
    regionale: (id) => ipcRenderer.invoke("account-regionale", id),
    regionali: () => ipcRenderer.invoke("account-regionali"),
  },
  computi: {
    elenco: () => ipcRenderer.invoke("computi-elenco"),
    registra: (info) => ipcRenderer.invoke("computi-registra", info),
    leggi: (percorso) => ipcRenderer.invoke("computi-leggi", percorso),
    togli: (percorso) => ipcRenderer.invoke("computi-togli", percorso),
    cestina: (percorso) => ipcRenderer.invoke("computi-cestina", percorso),
  },
  prezzari: {
    elenco: () => ipcRenderer.invoke("prezzari-elenco"),
    leggi: (id) => ipcRenderer.invoke("prezzari-leggi", id),
    salva: (d) => ipcRenderer.invoke("prezzari-salva", d),
    elimina: (id) => ipcRenderer.invoke("prezzari-elimina", id),
    onCambio: (fn) => ascolta("prezzari-cambio", fn),
  },
  mcp: {
    registra: (strumenti) => ipcRenderer.send("mcp-registra", strumenti),
    // fn riceve { nome, args } e restituisce (anche in modo asincrono) il testo del risultato
    onChiamata: (fn) => ascolta("mcp-chiamata", async ({ id, nome, args }) => {
      try { ipcRenderer.send("mcp-risposta", { id, ok: true, risultato: await fn({ nome, args }) }); }
      catch (e) { ipcRenderer.send("mcp-risposta", { id, ok: false, errore: String(e?.message || e) }); }
    }),
    onAttivita: (fn) => ascolta("mcp-attivita", fn),
    info: () => ipcRenderer.invoke("mcp-info"),
    configuraClaude: () => ipcRenderer.invoke("mcp-configura-claude"),
  },
});
