// Pagina iniziale «I miei computi»: elenco dei computi salvati, con apri, scarica ed elimina.
// Online i computi sono quelli dell'account; nel programma desktop sono i file aperti o salvati di recente
// e, se l'utente ha collegato l'account di app.studiotecnico.ai, anche i computi dell'account.
import React, { useEffect, useMemo, useState } from "react";

const euro = (n) => (Number(n) || 0).toLocaleString("it-IT", { style: "currency", currency: "EUR" });
const data = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const oggi = new Date();
  const stessoGiorno = d.toDateString() === oggi.toDateString();
  return stessoGiorno
    ? "oggi alle " + d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("it-IT", { day: "numeric", month: "short", year: d.getFullYear() === oggi.getFullYear() ? undefined : "numeric" });
};

function Righe({ voci, azioni, desktop, conto, lavoro, esegui, menu, setMenu }) {
  return (
    <ul className="home-lista">
      {voci.map((v) => (
        <li key={v.chiave} className={"home-voce" + (v.mancante ? " mancante" : "") + (v.esempio ? " esempio" : "")}>
          <button className="home-apri" onClick={() => !v.mancante && azioni.apri(v)} disabled={v.mancante || lavoro === v.chiave} title={v.mancante ? "Il file non si trova più in questa posizione" : "Apri il computo"}>
            <span className="home-titolo">{v.titolo || "Computo senza titolo"}{v.esempio && <span className="home-tag">dati inventati</span>}</span>
            {v.committente && <span className="home-committente">{v.committente}</span>}
            <span className="home-dett">
              {v.codice && <span className="home-codice">{v.codice}</span>}
              {v.mancante ? <span className="home-err">file non trovato</span> : <span>{euro(v.totale)}</span>}
              {v.quando && <span>{data(v.quando)}</span>}
            </span>
            {v.nota && <span className="home-nota" title={v.nota}>{v.nota}</span>}
          </button>
          <span className="home-comandi">
            {!v.mancante && (
              <span className="home-menu">
                <button className="btn" onClick={() => setMenu(menu === v.chiave ? null : v.chiave)} aria-expanded={menu === v.chiave} disabled={lavoro === v.chiave}>
                  {lavoro === v.chiave ? "Attendi…" : "Scarica"}
                </button>
                {menu === v.chiave && (
                  <span className="home-tendina" role="menu">
                    <button role="menuitem" onClick={() => esegui(v, azioni.json)}>{conto ? "Salva sul computer (JSON)" : desktop ? "Salva una copia (JSON)" : "File del computo (JSON)"}</button>
                    <button role="menuitem" onClick={() => esegui(v, azioni.excel)}>Excel</button>
                    {azioni.copiaNelConto && <button role="menuitem" onClick={() => esegui(v, azioni.copiaNelConto)}>Copia nel tuo account</button>}
                    {desktop && !conto && azioni.mostra && <button role="menuitem" onClick={() => { setMenu(null); azioni.mostra(v); }}>Mostra nella cartella</button>}
                  </span>
                )}
              </span>
            )}
            <button className="btn" onClick={() => esegui(v, azioni.elimina)} disabled={lavoro === v.chiave}>{v.mancante ? "Togli" : "Elimina"}</button>
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * voci: [{ chiave, titolo, codice, totale, quando, nota?, mancante? }]
 * azioni: { apri(v), json(v), excel(v), elimina(v), mostra?(v), copiaNelConto?(v) }
 * intro (solo online): avvia l'introduzione guidata con il computo di esempio
 * account (solo desktop): { stato: "no"|"carico"|"ok"|"errore", utente, attivo, voci, errore, inAccesso, accedi(), esci(), aggiorna(), azioni }
 */
export function ElencoComputi({ voci, caricamento, desktop, azioni, nuovo, importa, avviso, account, piano, intro }) {
  const [q, setQ] = useState("");
  const [versione, setVersione] = useState(null);
  const [verifico, setVerifico] = useState(false);
  useEffect(() => { if (desktop && window.ctDesktop?.versione) window.ctDesktop.versione().then(setVersione, () => {}); }, [desktop]);
  const verifica = async () => { setVerifico(true); try { await window.ctDesktop.verificaAggiornamenti(); } finally { setVerifico(false); } };
  const [menu, setMenu] = useState(null); // chiave della voce con il menu «Scarica» aperto
  const [lavoro, setLavoro] = useState(null);
  const filtra = (l) => {
    const t = q.trim().toLowerCase();
    return t ? l.filter((v) => [v.titolo, v.committente, v.codice, v.nota].some((x) => String(x ?? "").toLowerCase().includes(t))) : l;
  };
  const visibili = useMemo(() => filtra(voci), [voci, q]);
  const vociConto = account?.stato === "ok" ? account.voci : [];
  const visibiliConto = useMemo(() => filtra(vociConto), [vociConto, q]);
  const esegui = async (v, fn) => {
    setMenu(null); setLavoro(v.chiave);
    try { await fn(v); } finally { setLavoro(null); }
  };
  const comuni = { desktop, lavoro, esegui, menu, setMenu };

  return (
    <main className="home-computi">
      <div className="home-testa">
        <div>
          <h1>I miei computi</h1>
          <p className="aiuto">
            {desktop
              ? "I computi che hai aperto o salvato su questo computer. I file restano dove li hai messi tu."
              : "I computi salvati nel tuo account, disponibili su tutti i tuoi dispositivi."}
          </p>
        </div>
        <div className="home-azioni">
          <button className="btn pieno" onClick={nuovo}>Nuovo computo</button>
          {importa}
        </div>
      </div>
      {avviso}
      {piano && (
        <p className={"home-piano" + (piano.usati >= piano.max ? " pieno" : "")}>
          Piano gratuito: {Math.min(piano.usati, piano.max)} di {piano.max} computi salvati.{" "}
          <a href="https://app.studiotecnico.ai/account" target="_blank" rel="noreferrer">Con l'abbonamento sono illimitati</a>, con i prezzari regionali già pronti.
        </p>
      )}
      {voci.length + vociConto.length > 4 && (
        <input className="campo home-cerca" type="search" placeholder="Cerca per oggetto, committente, codice pratica o file" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca nei computi" />
      )}

      {account && <h2 className="home-sez">Su questo computer</h2>}
      {caricamento && <p className="aiuto">Carico i computi…</p>}
      {!caricamento && !voci.length && (
        <div className="home-vuoto">
          <p>{desktop ? "Non hai ancora aperto o salvato computi con ComputoTecnico." : "Non hai ancora computi salvati."}</p>
          <p className="aiuto">Crea un computo nuovo, oppure apri un file JSON o Excel di ComputoTecnico.</p>
        </div>
      )}
      {!!visibili.length && <Righe voci={visibili} azioni={azioni} {...comuni} />}
      {!caricamento && voci.length > 0 && !visibili.length && <p className="aiuto">Nessun computo corrisponde alla ricerca.</p>}

      {account && (
        <section className="home-conto">
          <div className="home-sez-testa">
            <h2 className="home-sez">Nel tuo account</h2>
            {account.stato === "ok" && (
              <span className="home-conto-chi">
                <button className="link" onClick={account.aggiorna}>Aggiorna</button>
              </span>
            )}
          </div>
          {account.stato === "no" && (
            <div className="home-vuoto">
              <p>Hai ComputoTecnico online (app.studiotecnico.ai)? Collega l'account per vedere qui anche i computi salvati online, aprirli e salvarli direttamente nell'account.</p>
              <p className="aiuto">Facoltativo: il programma funziona completo anche senza account.</p>
              <div className="home-azioni">
                <button className="btn" onClick={account.accedi} disabled={account.inAccesso}>{account.inAccesso ? "Completa l'accesso nel browser…" : "Accedi all'account"}</button>
              </div>
            </div>
          )}
          {account.stato === "carico" && <p className="aiuto">Carico i computi dell'account…</p>}
          {account.stato === "errore" && (
            <p className="aiuto">Non riesco a leggere l'account: {account.errore} <button className="link" onClick={account.aggiorna}>Riprova</button></p>
          )}
          {account.stato === "ok" && !account.attivo && (
            <p className="aiuto home-err">La prova è finita: puoi aprire e scaricare i computi dell'account, ma per salvarli serve l'abbonamento (app.studiotecnico.ai/account).</p>
          )}
          {account.stato === "ok" && !vociConto.length && <p className="aiuto">Nel tuo account non ci sono ancora computi. Per copiarne uno dal computer: Scarica › Copia nel tuo account.</p>}
          {!!visibiliConto.length && <Righe voci={visibiliConto} azioni={account.azioni} conto {...comuni} />}
        </section>
      )}
      {intro && (
        <footer className="home-piede">
          <span>Prima volta qui? Un giro di cinque passaggi con un computo di esempio.</span>
          <button className="btn" onClick={intro}>Rivedi l'introduzione</button>
        </footer>
      )}
      {desktop && window.ctDesktop?.verificaAggiornamenti && (
        <footer className="home-piede">
          {versione && <span>ComputoTecnico {versione}</span>}
          <button className="btn" onClick={verifica} disabled={verifico}>{verifico ? "Controllo…" : "Verifica aggiornamenti"}</button>
        </footer>
      )}
    </main>
  );
}
