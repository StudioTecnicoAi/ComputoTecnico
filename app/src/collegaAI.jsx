// «Collega la tua AI»: spiega e fa la configurazione MCP per Claude Desktop e per le altre app compatibili.
import React, { useEffect, useState } from "react";

export function CollegaAI({ chiudi, toast }) {
  const [info, setInfo] = useState(null);
  const [fatto, setFatto] = useState(null);
  const aggiorna = () => window.ctDesktop.mcp.info().then(setInfo, () => {});
  useEffect(() => {
    aggiorna();
    return window.ctDesktop.mcp.onAttivita(() => aggiorna());
  }, []);
  if (!info) return null;
  const json = JSON.stringify({ mcpServers: { "computotecnico-desktop": info.server } }, null, 2);
  const copia = async (t) => { try { await navigator.clipboard.writeText(t); toast("Copiato negli appunti"); } catch { toast("Non riesco a copiare: seleziona il testo e copialo a mano"); } };
  const configura = async () => {
    try { const r = await window.ctDesktop.mcp.configuraClaude(); setFatto(r.file); aggiorna(); }
    catch (e) { toast("Configurazione non riuscita: " + (e?.message || e)); }
  };
  const mac = info.piattaforma === "darwin";
  return (
    <div className="anteprima prezzari-win" role="dialog" aria-label="Collega la tua AI">
      <div className="ant-testa">
        <b className="ant-tit">Collega la tua AI</b>
        <span className="spazio" />
        <button className="btn" onClick={chiudi}>Chiudi</button>
      </div>
      <div className="pzw-corpo">
        <section className="pzw-sez">
          <p className="ai-stato">
            <span className={"pallino" + (info.ultimaChiamata ? " on" : "")} aria-hidden="true" />
            {info.ultimaChiamata ? "AI collegata: ultima richiesta alle " + new Date(info.ultimaChiamata.quando).toLocaleTimeString("it-IT") + " (" + info.ultimaChiamata.nome + ")" : info.configurato ? "Claude Desktop è configurato: in attesa della prima richiesta" : "Nessuna AI collegata"}
          </p>
          <p className="aiuto">ComputoTecnico non contiene un'intelligenza artificiale e non invia i tuoi computi a nessuno. Puoi collegare l'AI che usi già, con il tuo abbonamento: lei legge il computo aperto qui e lo modifica con gli stessi comandi che useresti tu. Le modifiche si vedono subito, si annullano con {mac ? "⌘Z" : "Ctrl+Z"} e il file lo salvi tu.</p>
          <p className="aiuto"><b>Dove si scrive:</b> non in questa finestra. Scrivi nella chat della tua app di AI (per esempio Claude Desktop), con ComputoTecnico aperto sul computo: l'AI usa gli strumenti di ComputoTecnico e tu vedi le modifiche comparire qui.</p>
        </section>

        <section className="pzw-sez">
          <h3>Claude Desktop</h3>
          <ol className="ai-passi">
            <li>Installa Claude Desktop da <a href="https://claude.ai/download" target="_blank" rel="noreferrer">claude.ai/download</a> e accedi con il tuo account.{info.claudeInstallato ? " (Risulta già installato.)" : ""}</li>
            <li>
              Premi il pulsante: aggiungo ComputoTecnico alla configurazione di Claude (la tua configurazione attuale viene salvata in una copia).
              <div className="ai-azioni">
                <button className="btn pieno" onClick={configura}>{info.configurato ? "Configura di nuovo" : "Configura Claude Desktop"}</button>
                {(fatto || info.configurato) && <button className="btn" onClick={() => window.ctDesktop.apriCartella(info.configClaude)}>Mostra il file</button>}
              </div>
              {fatto && <p className="aiuto ok">Fatto. Configurazione scritta in {fatto}</p>}
            </li>
            <li>Chiudi del tutto Claude Desktop ({mac ? "menu Claude › Esci" : "icona vicino all'orologio › Esci"}) e riaprilo.</li>
            <li>Con ComputoTecnico aperto su un computo, scrivi a Claude per esempio: «Nel computo aperto in ComputoTecnico aggiungi il massetto di 6 cm per 120 m² nella categoria SOTTOFONDI E MASSETTI».</li>
          </ol>
          <p className="aiuto">La prima volta Claude chiede il permesso di usare gli strumenti di ComputoTecnico: puoi consentirlo una volta o sempre.</p>
        </section>

        <section className="pzw-sez">
          <h3>Altre app con supporto MCP</h3>
          <p className="aiuto">Cursor, Visual Studio Code, LM Studio, Windsurf e le altre app che supportano i server MCP locali (stdio): incolla questa configurazione nel loro file dei server MCP. Nelle app che chiedono i campi separati usa comando, argomenti e variabili qui sotto.</p>
          <pre className="ai-json">{json}</pre>
          <div className="ai-azioni">
            <button className="btn" onClick={() => copia(json)}>Copia la configurazione</button>
          </div>
          <dl className="ai-campi">
            <dt>Comando</dt><dd><code>{info.server.command}</code></dd>
            <dt>Argomenti</dt><dd><code>{info.server.args.join(" ")}</code></dd>
            <dt>Variabili</dt><dd><code>{Object.entries(info.server.env).map(([k, v]) => k + "=" + v).join("  ")}</code></dd>
          </dl>
          <p className="aiuto">Se sposti o aggiorni ComputoTecnico in un'altra cartella, ripeti la configurazione.</p>
        </section>
      </div>
    </div>
  );
}
