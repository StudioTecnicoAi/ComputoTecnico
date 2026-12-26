// PDF del computo con jsPDF + jspdf-autotable, secondo l'aspetto scelto dall'utente.
import { jsPDF } from "jspdf";
import { autoTable } from "jspdf-autotable";
import { modello, num, CARATTERI_PDF } from "./modello.js";

const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const misto = (h, f) => rgb(h).map((x) => Math.round(x + (255 - x) * f));
const GRIGIO = [96, 104, 112];
const NERO = [24, 28, 32];

const cacheFont = new Map();
function b64(buf) {
  const u = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
async function datiFont(base, file) {
  if (!cacheFont.has(file)) cacheFont.set(file, fetch(base + "font/" + file).then((r) => { if (!r.ok) throw new Error("carattere " + file + " non trovato"); return r.arrayBuffer(); }).then(b64));
  return cacheFont.get(file);
}

// registra un carattere nel documento e restituisce il nome di famiglia da usare
async function registra(doc, id, opz) {
  const f = CARATTERI_PDF.find((x) => x.id === id);
  if (f?.std) return f.std;
  try {
    if (f) {
      for (const [stile, file] of Object.entries(f.file)) {
        const nome = id + "-" + stile + ".ttf";
        doc.addFileToVFS(nome, await datiFont(opz.base ?? "", file));
        doc.addFont(nome, id, stile);
      }
      doc.addFileToVFS(id + "-bi.ttf", await datiFont(opz.base ?? "", f.file.bold));
      doc.addFont(id + "-bi.ttf", id, "bolditalic");
      return id;
    }
    if (id?.startsWith("utente:") && opz.fontUtente) {
      const u = await opz.fontUtente(id.slice(7));
      if (u?.normal) {
        const fam = "u" + id.slice(7).replace(/[^A-Za-z0-9]/g, "");
        for (const stile of ["normal", "bold", "italic", "bolditalic"]) {
          const dati = u[stile] ?? (stile.includes("bold") ? u.bold ?? u.normal : u.normal);
          doc.addFileToVFS(fam + "-" + stile + ".ttf", dati);
          doc.addFont(fam + "-" + stile + ".ttf", fam, stile);
        }
        return fam;
      }
    }
  } catch (e) { opz.avviso?.("Carattere non disponibile, uso Helvetica (" + (e.message || e) + ")"); }
  return "helvetica";
}

function tipoImmagine(dataUrl) { return /^data:image\/png/i.test(dataUrl) ? "PNG" : "JPEG"; }
function misuraLogo(doc, logo, maxW, maxH) {
  const p = doc.getImageProperties(logo);
  const k = Math.min(maxW / p.width, maxH / p.height);
  return [p.width * k, p.height * k];
}

export async function generaPdf(c, a, opz = {}) {
  const M = modello(c);
  const oriz = a.orientamento === "orizzontale";
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: oriz ? "landscape" : "portrait", compress: true });
  doc.setProperties({ title: M.titolo + (M.oggetto ? " – " + M.oggetto : ""), creator: "ComputoTecnico" });
  const T = await registra(doc, a.carattere, opz);
  const TT = a.carattere_titoli === a.carattere ? T : await registra(doc, a.carattere_titoli, opz);
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const m = a.margine, fs = a.dimensione;
  const cT = rgb(a.colore_titoli), cF = rgb(a.colore_fasce), cR = rgb(a.colore_righe);
  const cTT = misto(a.colore_fasce, 0.86);
  const testa = 12 + (a.intestazione ? Math.min(3, a.intestazione.split("\n").length) * 3 : 0);
  const area = { top: m + testa, bottom: m + 9, left: m, right: m };
  const larg = W - 2 * m;
  // larghezza di una cella con quel testo, margini interni compresi: gli importi non devono mai andare a capo
  const ampiezza = (testo, stile, corpo, carattere = T, bordi = 2) => {
    doc.setFont(carattere, stile); doc.setFontSize(corpo);
    return doc.getTextWidth(String(testo)) + bordi + 0.4;
  };
  let primaPagina = 1;

  // ---------- copertina ----------
  if (a.copertina) {
    let y = m;
    if (a.logo) {
      try { const [lw, lh] = misuraLogo(doc, a.logo, 70, 30); doc.addImage(a.logo, tipoImmagine(a.logo), m, y, lw, lh); y += lh; } catch {}
    }
    if (a.intestazione) {
      doc.setFont(T, "normal"); doc.setFontSize(8.5); doc.setTextColor(...GRIGIO);
      doc.text(a.intestazione.split("\n").slice(0, 4), W - m, m + 4, { align: "right" });
    }
    y = Math.max(y + 18, H * 0.2);
    doc.setFont(T, "normal"); doc.setFontSize(11); doc.setTextColor(...NERO);
    for (const r of [M.comune, M.provincia].filter(Boolean)) { doc.text(r, m, y); y += 6; }
    if (M.committente) { y += 4; doc.setTextColor(...GRIGIO); doc.setFontSize(8.5); doc.text("COMMITTENTE", m, y); y += 5; doc.setTextColor(...NERO); doc.setFontSize(12); doc.text(doc.splitTextToSize(M.committente, larg), m, y); y += 7; }
    y = Math.max(y + 16, H * 0.42);
    doc.setFont(TT, "bold"); doc.setFontSize(oriz ? 26 : 24); doc.setTextColor(...cT);
    const tit = doc.splitTextToSize(M.titolo, larg); doc.text(tit, m, y); y += tit.length * 10;
    doc.setDrawColor(...cF); doc.setLineWidth(1.2); doc.line(m, y - 4, m + 40, y - 4);
    y += 4;
    if (M.oggetto) { doc.setFont(T, "normal"); doc.setFontSize(14); doc.setTextColor(...NERO); const o = doc.splitTextToSize(M.oggetto, larg * 0.85); doc.text(o, m, y); y += o.length * 6.5; }
    if (M.titoloLavori) { y += 2; doc.setFont(TT, "bold"); doc.setFontSize(10); doc.setTextColor(...cF); doc.text(M.titoloLavori, m, y); y += 6; }
    if (M.est && M.totale) {
      y += 8; doc.setFillColor(...cR); doc.rect(m, y - 5.5, 80, 13, "F");
      doc.setFont(T, "normal"); doc.setFontSize(8); doc.setTextColor(...GRIGIO); doc.text("IMPORTO DEI LAVORI", m + 4, y - 0.5);
      doc.setFont(T, "bold"); doc.setFontSize(12.5); doc.setTextColor(...cT); doc.text("€ " + num(M.totale), m + 4, y + 5);
    }
    const yb = H - m - 18;
    doc.setFont(T, "normal"); doc.setFontSize(10); doc.setTextColor(...NERO);
    if (M.data) doc.text(M.data, m, yb + 10);
    if (M.firma || M.tecnico) {
      const x = W - m - 70;
      doc.setFontSize(9); doc.setTextColor(...GRIGIO); doc.text(M.firma || "", x + 35, yb - 8, { align: "center" });
      doc.setDrawColor(...GRIGIO); doc.setLineWidth(0.2); doc.line(x, yb + 4, x + 70, yb + 4);
      doc.setTextColor(...NERO); doc.setFontSize(10); doc.text(M.tecnico || "", x + 35, yb + 10, { align: "center" });
    }
    doc.addPage();
    primaPagina = 2;
  }

  // ---------- computo ----------
  const misure = a.misure;
  const cols = [["n", "N.", 7], ["tar", "Tariffa", 15], ["des", "Designazione dei lavori", 0]];
  if (misure) cols.push(["par", "par.ug.", 11], ["lung", "lung.", 11.5], ["larg", "larg.", 11.5], ["h", "H/peso", 11.5]);
  cols.push(["q", "Quantità", 15]);
  if (M.est) cols.push(["p", "Prezzo €", 14], ["i", "Importo €", 17]);
  // le colonne dei numeri si allargano quanto serve; se alla descrizione restano meno di 45 mm si riduce il corpo dei numeri
  const minime = cols.map((x) => x[2]);
  let kn = 1;
  const allarga = () => {
    const w = Object.fromEntries(cols.map((x, k) => [x[0], minime[k]]));
    const almeno = (k, v) => { if (w[k] != null) w[k] = Math.max(w[k], v); };
    for (const x of cols.slice(3)) almeno(x[0], ampiezza(x[1], "bold", (fs - 0.5) * kn, TT));
    for (const r of M.righe) {
      if (r.tipo === "misura" && misure) {
        for (const k of ["par", "lung", "larg", "h"]) almeno(k, ampiezza(r.testoDims[k], "normal", (fs - 1) * kn, T, 1.5));
        almeno("q", ampiezza(num(r.qta), "normal", (fs - 0.8) * kn));
      } else if (r.tipo === "sommano") {
        almeno("q", ampiezza(num(r.qta), "bold", fs * kn));
        almeno("p", ampiezza(num(r.prezzo), "normal", fs * kn));
        almeno("i", ampiezza(num(r.importo), "bold", fs * kn));
      }
    }
    if (M.est) almeno("i", ampiezza("€ " + num(M.totale), "bold", fs + 0.5) - w.p); // il totale occupa le ultime due colonne
    return cols.map((x) => w[x[0]]);
  };
  let larghezze = allarga();
  const perDescrizione = () => larg - larghezze.reduce((s, x) => s + x, 0);
  while (perDescrizione() < 45 && kn > 0.7) { kn -= 0.05; larghezze = allarga(); }
  cols.forEach((x, k) => { x[2] = k === 2 ? Math.max(40, perDescrizione()) : larghezze[k]; });
  const ci = Object.fromEntries(cols.map((x, k) => [x[0], k]));
  const N = cols.length;
  const columnStyles = Object.fromEntries(cols.map((x, k) => [k, { cellWidth: x[2], halign: k >= 3 ? "right" : "left" }]));
  const vuote = () => Array(N).fill("");
  let alterna = false;
  const fondoVoce = () => (a.righe_alternate && alterna ? cR : null);
  const cella = (content, styles = {}) => ({ content, styles });
  const numero = { fontSize: fs * kn, overflow: "visible" };
  const blocchi = [[]];
  for (const r of M.righe) {
    let riga;
    if (r.tipo === "sup") {
      if (M.nuovaPagina === "supercategoria" && blocchi.at(-1).length) blocchi.push([]);
      riga = [{ content: r.codice + "   " + r.testo, colSpan: N, styles: { fillColor: cT, textColor: [255, 255, 255], font: TT, fontStyle: "bold", fontSize: fs + 1.5, cellPadding: { top: 2.2, bottom: 2.2, left: 2, right: 2 } } }];
    } else if (r.tipo === "cat") {
      if (M.nuovaPagina === "categoria" && blocchi.at(-1).length) blocchi.push([]);
      riga = [{ content: r.codice + "   " + r.testo, colSpan: N, styles: { fillColor: cTT, textColor: cT, font: TT, fontStyle: "bold", fontSize: fs + 1, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 } } }];
    } else if (r.tipo === "sub") {
      riga = [{ content: r.testo, colSpan: N, styles: { fontStyle: "bolditalic", textColor: cF, cellPadding: { top: 1.6, bottom: 0.8, left: 2, right: 2 } } }];
    } else if (r.tipo === "voce") {
      alterna = !alterna;
      riga = vuote().map((x) => cella(x));
      riga[0] = cella(String(r.n), { fontStyle: "bold", halign: "left" });
      riga[1] = cella(r.tariffa, { textColor: cF, fontSize: fs - 1 });
      riga[2] = cella(r.testo + (M.qe && r.impresa ? "\nImpresa: " + r.impresa : ""), {});
    } else if (r.tipo === "misura") {
      if (!misure || r.vuota) continue;
      riga = vuote().map((x) => cella(x));
      riga[2] = cella(r.testo ?? "", { textColor: GRIGIO, fontSize: fs - 0.8, cellPadding: { top: 0.5, bottom: 0.5, left: 5, right: 1 } });
      for (const k of ["par", "lung", "larg", "h"]) riga[ci[k]] = cella(r.testoDims[k], { textColor: GRIGIO, fontSize: (fs - 1) * kn, overflow: "visible", cellPadding: { top: 0.5, bottom: 0.5, left: 0.5, right: 1 } });
      riga[ci.q] = cella(r.qta == null ? "" : num(r.qta), { fontSize: (fs - 0.8) * kn, overflow: "visible", textColor: r.negativa ? [179, 38, 30] : GRIGIO, cellPadding: { top: 0.5, bottom: 0.5, left: 1, right: 1 } });
    } else if (r.tipo === "sommano") {
      riga = vuote().map((x) => cella(x));
      riga[2] = cella("SOMMANO " + r.um, { halign: "right", fontStyle: "bold", fontSize: fs - 0.5 });
      riga[ci.q] = cella(num(r.qta), { ...numero, fontStyle: "bold", lineWidth: { top: 0.2 }, lineColor: GRIGIO });
      if (M.est) {
        riga[ci.p] = cella(r.np ? "n.p." : num(r.prezzo), { ...numero, textColor: r.np ? [179, 38, 30] : NERO });
        riga[ci.i] = cella(r.importo == null ? "" : num(r.importo), { ...numero, fontStyle: "bold" });
      }
    } else if (r.tipo === "totcat" || r.tipo === "totsup") {
      if (!M.est) continue;
      const sup = r.tipo === "totsup";
      riga = [
        { content: r.testo, colSpan: N - 2, styles: { halign: "right", font: TT, fontStyle: "bold", textColor: cT, fillColor: sup ? cR : null, lineWidth: { top: 0.35 }, lineColor: cF } },
        { content: num(r.importo), colSpan: 2, styles: { halign: "right", overflow: "visible", fontStyle: "bold", textColor: cT, fillColor: sup ? cR : null, lineWidth: { top: 0.35 }, lineColor: cF } },
      ];
    }
    if (!riga) continue;
    if (["voce", "misura", "sommano"].includes(r.tipo)) {
      const f = fondoVoce();
      if (f) for (const x of riga) x.styles.fillColor = x.styles.fillColor ?? f;
    }
    blocchi.at(-1).push(riga);
  }
  if (M.est) blocchi.at(-1).push([
    { content: "TOTALE " + (M.titoloLavori || "LAVORI"), colSpan: N - 2, styles: { halign: "right", font: TT, fontStyle: "bold", fontSize: fs + 1.5, textColor: [255, 255, 255], fillColor: cT } },
    { content: "€ " + num(M.totale), colSpan: 2, styles: { overflow: "visible", fontStyle: "bold", fontSize: fs + 0.5, textColor: [255, 255, 255], fillColor: cT, halign: "right" } },
  ]);

  const testaTab = [cols.map((x, k) => ({ content: x[1], styles: { halign: k >= 3 ? "right" : "left", ...(k >= 3 ? { fontSize: (fs - 0.5) * kn } : {}) } }))];
  const base = {
    theme: "plain", margin: area, showHead: "everyPage", rowPageBreak: "avoid",
    styles: { font: T, fontSize: fs, cellPadding: { top: 1, bottom: 1, left: 1, right: 1 }, textColor: NERO, overflow: "linebreak", valign: "top" },
    headStyles: { font: TT, fontStyle: "bold", fontSize: fs - 0.5, textColor: cT, fillColor: cR, lineWidth: { bottom: 0.4 }, lineColor: cF, cellPadding: { top: 1.6, bottom: 1.6, left: 1, right: 1 } },
  };
  let y = area.top;
  const titoloSezione = (t, sotto) => {
    doc.setFont(TT, "bold"); doc.setFontSize(14); doc.setTextColor(...cT);
    doc.text(t, m, y + 5);
    y += 8;
    if (sotto) { doc.setFont(T, "normal"); doc.setFontSize(9); doc.setTextColor(...GRIGIO); const s = doc.splitTextToSize(sotto, larg); doc.text(s, m, y + 2); y += s.length * 4 + 2; }
    y += 2;
  };
  titoloSezione(M.titolo, [M.oggetto, M.titoloLavori].filter(Boolean).join(" · "));
  blocchi.forEach((b, k) => {
    if (k > 0) { doc.addPage(); y = area.top; }
    if (!b.length) return;
    autoTable(doc, { ...base, head: testaTab, body: b, startY: y, columnStyles });
    y = doc.lastAutoTable.finalY + 6;
  });

  // ---------- riepiloghi ----------
  const colonnaImporti = (minima, valori) => Math.max(minima, ...valori.map((x) => Math.max(ampiezza(num(x), "bold", fs), ampiezza(num(x), "bold", fs, TT))));
  const tabRiep = (righe, totale, titCol = "Descrizione") => {
    autoTable(doc, {
      ...base, startY: y, showHead: "everyPage",
      head: [[{ content: "Cod." }, { content: titCol }, { content: M.est ? "Importo €" : "", styles: { halign: "right" } }, { content: M.est ? "Incidenza" : "", styles: { halign: "right" } }]],
      body: righe.map((r) => [cella(r.codice ?? "", { textColor: cF }), r.testo, cella(M.est ? num(r.importo) : "", { halign: "right" }), cella(M.est && totale ? num((100 * r.importo) / totale, 2) + " %" : "", { halign: "right", textColor: GRIGIO })]),
      foot: M.est ? [[{ content: "TOTALE", colSpan: 2, styles: { halign: "right" } }, { content: num(totale), styles: { halign: "right" } }, { content: "100,00 %", styles: { halign: "right" } }]] : undefined,
      footStyles: { font: TT, fontStyle: "bold", textColor: cT, lineWidth: { top: 0.4 }, lineColor: cF },
      columnStyles: { 0: { cellWidth: 14 }, 2: { cellWidth: colonnaImporti(32, [totale, ...righe.map((r) => r.importo)]) }, 3: { cellWidth: 24 } },
      alternateRowStyles: a.righe_alternate ? { fillColor: cR } : undefined,
    });
    y = doc.lastAutoTable.finalY + 8;
  };
  if (a.riepilogo && (M.riepiloghi.length)) {
    doc.addPage(); y = area.top;
    titoloSezione("Riepilogo");
    if (M.riepiloghi.includes("supercategorie") && M.riepSup.length) { sottotitolo("Super categorie"); tabRiep(M.riepSup, M.totale); }
    if (M.riepiloghi.includes("categorie")) { sottotitolo("Categorie"); tabRiep(M.riepCat, M.totale); }
  }
  function sottotitolo(t) {
    if (y > H - area.bottom - 30) { doc.addPage(); y = area.top; }
    doc.setFont(TT, "bold"); doc.setFontSize(10.5); doc.setTextColor(...cF); doc.text(t.toUpperCase(), m, y + 4); y += 7;
  }

  // ---------- quadro economico per impresa ----------
  if (a.quadro_imprese && M.imprese.length) {
    doc.addPage(); y = area.top;
    titoloSezione("Quadro economico per impresa");
    for (const imp of M.imprese) {
      sottotitolo(imp.nome);
      tabRiep(imp.categorie.map((x) => ({ testo: x.testo + (M.multiSup ? "  (" + x.sup + ")" : "") , importo: x.importo })), imp.importo, "Categoria");
    }
    if (M.imprese.length > 1) { sottotitolo("Riepilogo imprese"); tabRiep(M.imprese.map((x, k) => ({ codice: String(k + 1), testo: x.nome, importo: x.importo })), M.totale, "Impresa"); }
  }

  // ---------- SAL (l'ultimo) ----------
  if (a.sal && M.sal.length && M.est) {
    const s = M.sal.at(-1);
    doc.addPage(); y = area.top;
    titoloSezione("Stato di avanzamento lavori n. " + s.n, s.data ? "Lavori eseguiti a tutto il " + s.data : "");
    const righeSal = (rr, chiave) => rr.map((r) => [cella(r.codice ?? "", { textColor: cF }), r[chiave], cella(num(r.importo), { halign: "right" }), cella(num(r.eseguito), { halign: "right", fontStyle: "bold" }), cella(r.importo ? num((100 * r.eseguito) / r.importo, 1) + " %" : "", { halign: "right", textColor: GRIGIO })]);
    const tabSal = (rr, chiave, tit) => {
      const tc = rr.reduce((x, r) => x + r.importo, 0), te = rr.reduce((x, r) => x + r.eseguito, 0);
      autoTable(doc, {
        ...base, startY: y,
        head: [["Cod.", tit, { content: "Contratto €", styles: { halign: "right" } }, { content: "Eseguito €", styles: { halign: "right" } }, { content: "%", styles: { halign: "right" } }]],
        body: righeSal(rr, chiave),
        foot: [[{ content: "TOTALE", colSpan: 2, styles: { halign: "right" } }, { content: num(tc), styles: { halign: "right" } }, { content: num(te), styles: { halign: "right" } }, { content: tc ? num((100 * te) / tc, 1) + " %" : "", styles: { halign: "right" } }]],
        footStyles: { font: TT, fontStyle: "bold", textColor: cT, lineWidth: { top: 0.4 }, lineColor: cF },
        columnStyles: { 0: { cellWidth: 14 }, 2: { cellWidth: colonnaImporti(28, [tc, ...rr.map((r) => r.importo)]) }, 3: { cellWidth: colonnaImporti(28, [te, ...rr.map((r) => r.eseguito)]) }, 4: { cellWidth: 18 } },
      });
      y = doc.lastAutoTable.finalY + 8;
    };
    sottotitolo("Per categoria");
    tabSal(s.perCat.filter((x) => x.importo || x.eseguito), "testo", "Categoria");
    if (s.perImp.length > 1) { sottotitolo("Per impresa"); tabSal(s.perImp.map((x, k) => ({ ...x, codice: String(k + 1) })), "nome", "Impresa"); }
    autoTable(doc, {
      ...base, startY: y, showHead: false,
      body: [["Lavori eseguiti a tutto il presente SAL", num(s.eseguito)], ["A dedurre lavori dei SAL precedenti", num(s.precedente)], ["Importo del presente SAL", num(Math.round((s.eseguito - s.precedente) * 100) / 100)]],
      columnStyles: { 0: { halign: "right" }, 1: { cellWidth: colonnaImporti(34, [s.eseguito, s.precedente]), halign: "right", fontStyle: "bold" } },
      didParseCell: (d) => { if (d.row.index === 2) { d.cell.styles.fillColor = cR; d.cell.styles.textColor = cT; d.cell.styles.fontStyle = "bold"; d.cell.styles.font = TT; } },
    });
  }

  // ---------- intestazione e piè di pagina ----------
  const n = doc.getNumberOfPages();
  let logoP = null;
  if (a.logo && a.logo_in_pagine) { try { logoP = misuraLogo(doc, a.logo, 34, 9); } catch {} }
  for (let p = primaPagina; p <= n; p++) {
    doc.setPage(p);
    let x = m;
    const yT = m;
    if (logoP) { try { doc.addImage(a.logo, tipoImmagine(a.logo), m, yT - 1, logoP[0], logoP[1]); x = m + logoP[0] + 4; } catch {} }
    doc.setFont(T, "normal"); doc.setFontSize(7.5); doc.setTextColor(...GRIGIO);
    if (a.intestazione) doc.text(a.intestazione.split("\n").slice(0, 3), x, yT + 2.5);
    const dx = [M.oggetto, M.committente].filter(Boolean);
    if (dx.length) doc.text(dx.map((t) => (t.length > 70 ? t.slice(0, 68) + "…" : t)), W - m, yT + 2.5, { align: "right" });
    const yl = m + testa - 3;
    doc.setDrawColor(...cF); doc.setLineWidth(0.4); doc.line(m, yl, W - m, yl);
    const yf = H - m - 2;
    doc.setLineWidth(0.15); doc.setDrawColor(...GRIGIO); doc.line(m, yf - 4, W - m, yf - 4);
    doc.setFontSize(7.5); doc.setTextColor(...GRIGIO);
    if (a.piede) doc.text(a.piede.split("\n")[0], m, yf);
    doc.text("Pag. " + (p - primaPagina + 1) + " di " + (n - primaPagina + 1), W - m, yf, { align: "right" });
  }
  return { nome: M.nomeFile, pdf: doc.output("arraybuffer"), pagine: n };
}
