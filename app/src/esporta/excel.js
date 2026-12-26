// Excel del computo con ExcelJS: formule vive per quantità, importi e totali; stile dall'aspetto scelto.
// Il computo completo viaggia anche in un foglio nascosto, così il file si riapre in ComputoTecnico senza perdite.
import ExcelJS from "exceljs";
import { modello } from "./modello.js";
import { calcola } from "../calc.js";
import { riportaModifiche } from "./excelModifiche.js";

const argb = (h) => "FF" + h.replace("#", "").toUpperCase();
const chiaro = (h, f) => "FF" + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) + (255 - parseInt(h.slice(i, i + 2), 16)) * f).toString(16).padStart(2, "0")).join("").toUpperCase();
const NUM = "#,##0.00";
const FOGLIO_DATI = "_ComputoTecnico";
const testoHF = (t) => String(t ?? "").replace(/&/g, "&&").split("\n")[0].slice(0, 80);

export async function generaExcel(c, a) {
  const M = modello(c);
  const wb = new ExcelJS.Workbook();
  wb.creator = "ComputoTecnico";
  wb.created = new Date();
  const F = a.carattere_excel || "Calibri";
  const fs = Math.round(a.dimensione + 1.5);
  const font = (x = {}) => ({ name: F, size: fs, ...x });
  const fill = (h) => ({ type: "pattern", pattern: "solid", fgColor: { argb: h } });
  const cT = argb(a.colore_titoli), cF = argb(a.colore_fasce), cR = argb(a.colore_righe), cTT = chiaro(a.colore_fasce, 0.86);
  const GRIGIO = "FF606870";
  const imposta = (ws, righeTitolo) => {
    ws.pageSetup = {
      paperSize: 9, orientation: a.orientamento === "orizzontale" ? "landscape" : "portrait",
      fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: a.margine / 25.4, right: a.margine / 25.4, top: (a.margine + 8) / 25.4, bottom: (a.margine + 6) / 25.4, header: a.margine / 25.4 / 2, footer: a.margine / 25.4 / 2 },
      ...(righeTitolo ? { printTitlesRow: righeTitolo } : {}),
    };
    ws.headerFooter = {
      oddHeader: "&L&8" + testoHF(a.intestazione) + "&R&8" + testoHF(M.oggetto),
      oddFooter: "&L&8" + testoHF(a.piede) + "&R&8Pag. &P di &N",
    };
  };
  let logoId = null;
  if (a.logo) {
    try { logoId = wb.addImage({ base64: a.logo, extension: /^data:image\/png/i.test(a.logo) ? "png" : "jpeg" }); } catch { logoId = null; }
  }

  let cellaTotaleCopertina = null; // si scrive dopo il foglio Computo, di cui richiama il totale

  // ---------- copertina ----------
  if (a.copertina) {
    const ws = wb.addWorksheet("Copertina", { views: [{ showGridLines: false }] });
    ws.columns = [{ width: 4 }, { width: 70 }, { width: 30 }];
    let r = 2;
    if (logoId != null) {
      const dim = await dimensioniImmagine(a.logo);
      const k = Math.min(260 / dim.w, 110 / dim.h);
      ws.addImage(logoId, { tl: { col: 1, row: 1 }, ext: { width: dim.w * k, height: dim.h * k } });
      r = 9;
    }
    const scrivi = (t, f, h) => { const cell = ws.getCell(r, 2); cell.value = t; cell.font = font(f); cell.alignment = { wrapText: true, vertical: "top" }; if (h) ws.getRow(r).height = h; r++; };
    for (const t of [M.comune, M.provincia].filter(Boolean)) scrivi(t, { size: fs + 1 });
    if (M.committente) { r++; scrivi("COMMITTENTE", { size: fs - 1, color: { argb: GRIGIO } }); scrivi(M.committente, { size: fs + 2 }); }
    r += 2;
    scrivi(M.titolo, { size: 22, bold: true, color: { argb: cT } }, 32);
    ws.getCell(r - 1, 2).border = { bottom: { style: "thick", color: { argb: cF } } };
    r++;
    if (M.oggetto) scrivi(M.oggetto, { size: 14 }, 40);
    if (M.titoloLavori) scrivi(M.titoloLavori, { bold: true, color: { argb: cF } });
    if (M.est) { r++; scrivi("IMPORTO DEI LAVORI", { size: fs - 1, color: { argb: GRIGIO } }); const cell = ws.getCell(r, 2); cellaTotaleCopertina = cell; cell.numFmt = "€ " + NUM; cell.font = font({ size: 14, bold: true, color: { argb: cT } }); cell.alignment = { horizontal: "left" }; r++; }
    r += 3;
    if (M.data) scrivi(M.data);
    if (M.firma || M.tecnico) {
      const f1 = ws.getCell(r, 3); f1.value = M.firma; f1.font = font({ color: { argb: GRIGIO } }); f1.alignment = { horizontal: "center" };
      const f2 = ws.getCell(r + 3, 3); f2.value = M.tecnico; f2.font = font(); f2.alignment = { horizontal: "center" }; f2.border = { top: { style: "thin", color: { argb: GRIGIO } } };
    }
    imposta(ws);
  }

  // ---------- computo ----------
  const ws = wb.addWorksheet("Computo", { views: [{ state: "frozen", ySplit: 5, showGridLines: false }] });
  const col = [["n", "N.", 6], ["tar", "Tariffa", 13], ["des", "Designazione dei lavori", a.orientamento === "orizzontale" ? 80 : 56]];
  if (a.misure) col.push(["par", "par.ug.", 8], ["lung", "lung.", 9], ["larg", "larg.", 9], ["h", "H/peso", 9]);
  col.push(["q", "Quantità", 12]);
  if (M.est) col.push(["p", "Prezzo €", 12], ["i", "Importo €", 14]);
  if (M.qe) col.push(["imp", "Impresa", 20]);
  col.push(["cat", "categoria", 4]);
  const K = Object.fromEntries(col.map((x, k) => [x[0], k + 1]));
  const L = (k) => ws.getColumn(K[k]).letter;
  ws.columns = col.map((x) => ({ width: x[2] }));
  ws.getColumn(K.cat).hidden = true;
  const N = col.length - 1;
  const intest = (r, t, f) => { ws.mergeCells(r, 1, r, N); const cell = ws.getCell(r, 1); cell.value = t; cell.font = font(f); };
  intest(1, M.titolo, { size: fs + 5, bold: true, color: { argb: cT } });
  ws.getRow(1).height = 24;
  intest(2, [M.oggetto, M.titoloLavori].filter(Boolean).join(" · "), {});
  intest(3, [M.committente, M.comune, M.data].filter(Boolean).join(" · "), { color: { argb: GRIGIO } });
  const hr = ws.getRow(5);
  col.forEach((x, k) => {
    if (x[0] === "cat") return;
    const cell = hr.getCell(k + 1);
    cell.value = x[1];
    cell.font = font({ bold: true, size: fs - 1, color: { argb: cT } });
    cell.fill = fill(cR);
    cell.border = { bottom: { style: "medium", color: { argb: cF } } };
    cell.alignment = { horizontal: k >= 3 ? "right" : "left", vertical: "middle" };
  });
  hr.height = 20;

  let r = 6;
  let catInizio = null, catNome = "", supCelle = [], catCelle = [], tuttiCat = [];
  let misInizio = null;
  let alterna = false;
  const rigaFill = (riga, h) => { for (let k = 1; k <= N; k++) riga.getCell(k).fill = fill(h); };
  const totCatRiga = {}, totSupRiga = {};
  const sommanoRiga = {}; // id della voce → riga del suo SOMMANO, per i «vedi voce» e per il SAL
  const rimandi = [];
  for (const x of M.righe) {
    const riga = ws.getRow(r);
    if (x.tipo === "sup") {
      ws.mergeCells(r, 1, r, N);
      riga.getCell(1).value = x.codice + "   " + x.testo;
      riga.getCell(1).font = font({ bold: true, size: fs + 1, color: { argb: "FFFFFFFF" } });
      rigaFill(riga, cT); riga.height = 20;
      supCelle = [];
    } else if (x.tipo === "cat") {
      ws.mergeCells(r, 1, r, N);
      riga.getCell(1).value = x.codice + "   " + x.testo;
      riga.getCell(1).font = font({ bold: true, color: { argb: cT } });
      rigaFill(riga, cTT); riga.height = 18;
      catInizio = r + 1; catNome = x.gruppo;
    } else if (x.tipo === "sub") {
      riga.getCell(K.des).value = x.testo;
      riga.getCell(K.des).font = font({ bold: true, italic: true, color: { argb: cF } });
    } else if (x.tipo === "voce") {
      alterna = !alterna;
      riga.getCell(K.n).value = x.n;
      riga.getCell(K.n).font = font({ bold: true });
      riga.getCell(K.n).alignment = { vertical: "top", horizontal: "left" };
      riga.getCell(K.tar).value = x.tariffa;
      riga.getCell(K.tar).font = font({ size: fs - 1, color: { argb: cF } });
      riga.getCell(K.tar).alignment = { vertical: "top" };
      riga.getCell(K.des).value = x.testo;
      riga.getCell(K.des).font = font();
      riga.getCell(K.des).alignment = { wrapText: true, vertical: "top" };
      if (M.qe) riga.getCell(K.imp).value = x.impresa || null;
      misInizio = r + 1;
      if (a.righe_alternate && alterna) rigaFill(riga, cR);
    } else if (x.tipo === "misura") {
      if (!a.misure || x.vuota) continue;
      const des = riga.getCell(K.des);
      des.value = x.testo || null;
      des.font = font({ size: fs - 1, color: { argb: GRIGIO } });
      des.alignment = { indent: 2, wrapText: true, vertical: "top" };
      for (const k of ["par", "lung", "larg", "h"]) {
        const v = x.dims[k] ?? x.illeggibili[k];
        if (v == null) continue;
        const cell = riga.getCell(K[k]);
        cell.value = v; cell.numFmt = "#,##0.00##"; cell.font = font({ size: fs - 1, color: { argb: GRIGIO } });
      }
      if (x.qta != null) {
        const cell = riga.getCell(K.q);
        const dims = `${L("par")}${r}:${L("h")}${r}`;
        if (x.vedi) rimandi.push({ cell, id: x.vedi, dims, qta: x.qta });
        cell.value = x.diretta || x.vedi ? x.qta : { formula: `ROUND(PRODUCT(${dims}),2)`, result: x.qta };
        cell.numFmt = NUM; cell.font = font({ size: fs - 1, color: { argb: x.negativa ? "FFB3261E" : GRIGIO } });
      }
      if (a.righe_alternate && alterna) rigaFill(riga, cR);
    } else if (x.tipo === "sommano") {
      riga.getCell(K.des).value = "SOMMANO " + x.um;
      riga.getCell(K.des).font = font({ bold: true, size: fs - 0.5 });
      riga.getCell(K.des).alignment = { horizontal: "right" };
      const q = riga.getCell(K.q);
      q.value = a.misure && misInizio && misInizio <= r - 1 ? { formula: `ROUND(SUM(${L("q")}${misInizio}:${L("q")}${r - 1}),2)`, result: x.qta } : x.qta;
      q.numFmt = NUM; q.font = font({ bold: true }); q.border = { top: { style: "thin", color: { argb: GRIGIO } } };
      if (M.est) {
        const p = riga.getCell(K.p);
        if (x.np) { p.value = "n.p."; p.font = font({ color: { argb: "FFB3261E" } }); p.alignment = { horizontal: "right" }; }
        else { p.value = x.prezzo; p.numFmt = NUM; p.font = font(); }
        const i = riga.getCell(K.i);
        i.value = x.np ? null : { formula: `ROUND(${L("q")}${r}*${L("p")}${r},2)`, result: x.importo ?? 0 };
        i.numFmt = NUM; i.font = font({ bold: true });
      }
      riga.getCell(K.cat).value = catNome;
      sommanoRiga[x.id] = r;
      if (a.righe_alternate && alterna) rigaFill(riga, cR);
      misInizio = null;
    } else if (x.tipo === "totcat" || x.tipo === "totsup") {
      if (!M.est) continue;
      const sup = x.tipo === "totsup";
      ws.mergeCells(r, 1, r, K.i - 1);
      riga.getCell(1).value = x.testo;
      riga.getCell(1).font = font({ bold: true, color: { argb: cT } });
      riga.getCell(1).alignment = { horizontal: "right" };
      const i = riga.getCell(K.i);
      const f = sup ? supCelle.map((rr) => `${L("i")}${rr}`).join("+") : `SUM(${L("i")}${catInizio}:${L("i")}${r - 1})`;
      i.value = { formula: f || "0", result: x.importo };
      i.numFmt = NUM; i.font = font({ bold: true, color: { argb: cT } });
      for (let k = 1; k <= N; k++) { riga.getCell(k).border = { top: { style: "thin", color: { argb: cF } } }; if (sup) riga.getCell(k).fill = fill(cR); }
      if (sup) { tuttiCat.push(r); totSupRiga[x.gruppo] = r; } else { supCelle.push(r); catCelle.push(r); totCatRiga[x.gruppo] = r; }
    }
    r++;
  }
  for (const x of rimandi) if (sommanoRiga[x.id]) x.cell.value = { formula: `ROUND(PRODUCT(${L("q")}${sommanoRiga[x.id]},${x.dims}),2)`, result: x.qta };
  if (M.est) {
    const riga = ws.getRow(r + 1);
    ws.mergeCells(r + 1, 1, r + 1, K.i - 1);
    riga.getCell(1).value = "TOTALE " + (M.titoloLavori || "LAVORI");
    riga.getCell(1).alignment = { horizontal: "right" };
    const i = riga.getCell(K.i);
    i.value = { formula: catCelle.map((rr) => `${L("i")}${rr}`).join("+") || "0", result: M.totale };
    i.numFmt = "€ " + NUM;
    for (let k = 1; k <= N; k++) { riga.getCell(k).fill = fill(cT); riga.getCell(k).font = font({ bold: true, color: { argb: "FFFFFFFF" }, size: fs + 1 }); }
    riga.height = 22;
  }
  imposta(ws, "5:5");
  const totaleCella = M.est ? `Computo!$${L("i")}$${r + 1}` : null;
  if (cellaTotaleCopertina) cellaTotaleCopertina.value = { formula: totaleCella, result: M.totale };

  // ---------- riepilogo ----------
  if (a.riepilogo && M.est) {
    const wr = wb.addWorksheet("Riepilogo", { views: [{ showGridLines: false }] });
    wr.columns = [{ width: 8 }, { width: 56 }, { width: 16 }, { width: 12 }];
    let y = 1;
    const tit = (t, s) => { const c1 = wr.getCell(y, 1); c1.value = t; c1.font = font(s); y++; };
    tit("RIEPILOGO", { size: fs + 4, bold: true, color: { argb: cT } });
    tit(M.oggetto, { color: { argb: GRIGIO } });
    y++;
    const tabella = (titolo, righe, cella) => {
      tit(titolo.toUpperCase(), { bold: true, color: { argb: cF } });
      const h = wr.getRow(y);
      ["Cod.", "Descrizione", "Importo €", "Incidenza"].forEach((t, k) => { const cc = h.getCell(k + 1); cc.value = t; cc.font = font({ bold: true, size: fs - 1, color: { argb: cT } }); cc.fill = fill(cR); cc.border = { bottom: { style: "medium", color: { argb: cF } } }; cc.alignment = { horizontal: k >= 2 ? "right" : "left" }; });
      y++;
      const y0 = y;
      for (const x of righe) {
        const rw = wr.getRow(y);
        rw.getCell(1).value = x.codice; rw.getCell(1).font = font({ color: { argb: cF } });
        rw.getCell(2).value = x.testo; rw.getCell(2).font = font();
        const ref = cella(x);
        rw.getCell(3).value = ref ? { formula: ref, result: x.importo } : x.importo; rw.getCell(3).numFmt = NUM; rw.getCell(3).font = font();
        rw.getCell(4).value = { formula: `IF(${totaleCella}=0,0,C${y}/${totaleCella})`, result: M.totale ? x.importo / M.totale : 0 }; rw.getCell(4).numFmt = "0.00%"; rw.getCell(4).font = font({ color: { argb: GRIGIO } });
        if (a.righe_alternate && (y - y0) % 2) for (let k = 1; k <= 4; k++) rw.getCell(k).fill = fill(cR);
        y++;
      }
      const rt = wr.getRow(y);
      rt.getCell(2).value = "TOTALE"; rt.getCell(2).alignment = { horizontal: "right" };
      rt.getCell(3).value = { formula: `SUM(C${y0}:C${y - 1})`, result: M.totale }; rt.getCell(3).numFmt = NUM;
      rt.getCell(4).value = { formula: `SUM(D${y0}:D${y - 1})`, result: 1 }; rt.getCell(4).numFmt = "0.00%";
      for (let k = 1; k <= 4; k++) { rt.getCell(k).font = font({ bold: true, color: { argb: cT } }); rt.getCell(k).border = { top: { style: "medium", color: { argb: cF } } }; }
      y += 3;
    };
    if (M.riepiloghi.includes("supercategorie") && M.multiSup) tabella("Super categorie", M.riepSup, (x) => (totSupRiga[x.testo] ? `Computo!${L("i")}${totSupRiga[x.testo]}` : null));
    if (M.riepiloghi.includes("categorie") || !M.multiSup) tabella("Categorie", M.riepCat, (x) => (totCatRiga[x.sup + "/" + x.testo] ? `Computo!${L("i")}${totCatRiga[x.sup + "/" + x.testo]}` : null));
    imposta(wr);
  }

  // ---------- quadro economico per impresa ----------
  if (a.quadro_imprese && M.imprese.length) {
    const wq = wb.addWorksheet("Quadro economico", { views: [{ showGridLines: false }] });
    wq.columns = [{ width: 6 }, { width: 60 }, { width: 18 }];
    let y = 1;
    wq.getCell(y, 1).value = "QUADRO ECONOMICO PER IMPRESA"; wq.getCell(y, 1).font = font({ size: fs + 4, bold: true, color: { argb: cT } }); y += 2;
    const totImp = [];
    const ci = L("i"), cimp = L("imp"), ccat = L("cat");
    for (const imp of M.imprese) {
      wq.getCell(y, 1).value = imp.nome; wq.getCell(y, 1).font = font({ bold: true, color: { argb: "FFFFFFFF" } });
      for (let k = 1; k <= 3; k++) wq.getCell(y, k).fill = fill(cT);
      y++;
      const y0 = y;
      for (const x of imp.categorie) {
        wq.getCell(y, 2).value = x.testo + (M.multiSup ? "  (" + x.sup + ")" : ""); wq.getCell(y, 2).font = font();
        const crit = imp.nome === "Senza impresa" ? `""` : `"${imp.nome.replace(/"/g, '""')}"`;
        wq.getCell(y, 3).value = { formula: `SUMIFS(Computo!${ci}:${ci},Computo!${cimp}:${cimp},${crit},Computo!${ccat}:${ccat},"${(x.sup + "/" + x.testo).replace(/"/g, '""')}")`, result: x.importo };
        wq.getCell(y, 3).numFmt = NUM; wq.getCell(y, 3).font = font();
        y++;
      }
      wq.getCell(y, 2).value = "Totale " + imp.nome; wq.getCell(y, 2).alignment = { horizontal: "right" };
      wq.getCell(y, 3).value = { formula: `SUM(C${y0}:C${y - 1})`, result: imp.importo }; wq.getCell(y, 3).numFmt = NUM;
      for (let k = 2; k <= 3; k++) { wq.getCell(y, k).font = font({ bold: true, color: { argb: cT } }); wq.getCell(y, k).border = { top: { style: "thin", color: { argb: cF } } }; }
      totImp.push(y);
      y += 2;
    }
    wq.getCell(y, 2).value = "TOTALE LAVORI"; wq.getCell(y, 2).alignment = { horizontal: "right" };
    wq.getCell(y, 3).value = { formula: totImp.map((x) => "C" + x).join("+"), result: M.totale }; wq.getCell(y, 3).numFmt = "€ " + NUM;
    for (let k = 1; k <= 3; k++) { wq.getCell(y, k).fill = fill(cT); wq.getCell(y, k).font = font({ bold: true, color: { argb: "FFFFFFFF" } }); }
    imposta(wq);
  }

  // ---------- SAL: quantità e importi eseguiti per voce ----------
  if (a.sal && (c.sal?.length ?? 0) && M.est) {
    const rs = calcola(c);
    const nS = c.sal.length;
    const wsS = wb.addWorksheet("SAL", { views: [{ state: "frozen", ySplit: 4, xSplit: 3, showGridLines: false }] });
    wsS.columns = [{ width: 6 }, { width: 12 }, { width: 44 }, { width: 8 }, { width: 11 }, { width: 11 }, { width: 13 }, ...Array.from({ length: nS * 3 }, () => ({ width: 12 }))];
    wsS.getCell(1, 1).value = "STATO DI AVANZAMENTO LAVORI"; wsS.getCell(1, 1).font = font({ size: fs + 4, bold: true, color: { argb: cT } });
    wsS.getCell(2, 1).value = M.oggetto; wsS.getCell(2, 1).font = font({ color: { argb: GRIGIO } });
    const h1 = wsS.getRow(3), h2 = wsS.getRow(4);
    ["N.", "Tariffa", "Designazione", "U.m.", "Quantità", "Prezzo €", "Importo €"].forEach((t, k) => { h2.getCell(k + 1).value = t; });
    for (let s = 0; s < nS; s++) {
      const c0 = 8 + s * 3;
      wsS.mergeCells(3, c0, 3, c0 + 2);
      h1.getCell(c0).value = "SAL " + String(s + 1).padStart(2, "0") + (c.sal[s].data ? " · " + c.sal[s].data : "");
      h1.getCell(c0).alignment = { horizontal: "center" };
      h1.getCell(c0).font = font({ bold: true, color: { argb: "FFFFFFFF" } }); h1.getCell(c0).fill = fill(cF);
      ["Q. eseguita", "Importo €", "%"].forEach((t, k) => { h2.getCell(c0 + k).value = t; });
    }
    for (let k = 1; k <= 7 + nS * 3; k++) { const cc = h2.getCell(k); cc.font = font({ bold: true, size: fs - 1, color: { argb: cT } }); cc.fill = fill(cR); cc.border = { bottom: { style: "medium", color: { argb: cF } } }; cc.alignment = { horizontal: k >= 4 ? "right" : "left", wrapText: true }; }
    let y = 5;
    const y0 = y;
    for (const x of rs) {
      const rw = wsS.getRow(y);
      rw.getCell(1).value = x.n; rw.getCell(2).value = x.v.tariffa ?? ""; rw.getCell(3).value = (x.v.descrizione ?? "").slice(0, 120);
      rw.getCell(4).value = x.v.um ?? ""; const rc = sommanoRiga[x.v.id];
      rw.getCell(5).value = rc ? { formula: `Computo!${L("q")}${rc}`, result: x.quantita } : x.quantita;
      rw.getCell(6).value = x.v.prezzo == null ? null : rc ? { formula: `Computo!${L("p")}${rc}`, result: x.v.prezzo } : x.v.prezzo;
      rw.getCell(7).value = { formula: `ROUND(E${y}*F${y},2)`, result: x.importo ?? 0 };
      for (let s = 0; s < nS; s++) {
        const c0 = 8 + s * 3, lq = wsS.getColumn(c0).letter;
        rw.getCell(c0).value = x.salQ[s] || null;
        rw.getCell(c0 + 1).value = { formula: `ROUND(${lq}${y}*F${y},2)`, result: x.salI[s] ?? 0 };
        rw.getCell(c0 + 2).value = { formula: `IF(E${y}=0,0,${lq}${y}/E${y})`, result: x.quantita ? (x.salQ[s] ?? 0) / x.quantita : 0 };
        rw.getCell(c0 + 2).numFmt = "0%";
      }
      for (let k = 1; k <= 7 + nS * 3; k++) { const cc = rw.getCell(k); cc.font = font({ size: fs - 1 }); if (k >= 5 && !cc.numFmt) cc.numFmt = NUM; }
      y++;
    }
    const rt = wsS.getRow(y);
    rt.getCell(3).value = "TOTALE";
    rt.getCell(7).value = { formula: `SUM(G${y0}:G${y - 1})`, result: M.totale };
    for (let s = 0; s < nS; s++) { const c0 = 8 + s * 3, li = wsS.getColumn(c0 + 1).letter; rt.getCell(c0 + 1).value = { formula: `SUM(${li}${y0}:${li}${y - 1})`, result: M.sal[s].eseguito }; }
    for (let k = 1; k <= 7 + nS * 3; k++) { const cc = rt.getCell(k); cc.font = font({ bold: true, color: { argb: cT } }); cc.numFmt = NUM; cc.border = { top: { style: "medium", color: { argb: cF } } }; }
    imposta(wsS, "3:4");
  }

  // ---------- dati completi per riaprire il file ----------
  const wd = wb.addWorksheet(FOGLIO_DATI);
  wd.state = "veryHidden";
  const js = JSON.stringify({ formato: "computotecnico", versione: 1, computo: c });
  for (let k = 0, y = 1; k < js.length; k += 30000, y++) wd.getCell(y, 1).value = js.slice(k, k + 30000);

  const buf = await wb.xlsx.writeBuffer();
  return { nome: M.nomeFile, xlsx: buf, fogli: wb.worksheets.filter((w) => w.state !== "veryHidden").map((w) => w.name) };
}

// rilegge un Excel prodotto da ComputoTecnico: { computo, modifiche, ignorate, originale }.
// I dati completi vengono dal foglio nascosto; prezzi, misure e testi cambiati a mano nel foglio «Computo» si riportano.
export async function leggiExcel(buf) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const wd = wb.getWorksheet(FOGLIO_DATI);
  if (!wd) throw new Error("questo Excel non è stato creato con ComputoTecnico: apri il file .json del computo, oppure importa le voci dal prezzario");
  let js = "";
  wd.eachRow((row) => { js += String(row.getCell(1).value ?? ""); });
  const d = JSON.parse(js);
  if (d.formato !== "computotecnico" || !Array.isArray(d.computo?.voci)) throw new Error("dati del computo non validi");
  return { ...riportaModifiche(d.computo, wb.getWorksheet("Computo")), originale: d.computo };
}

function dimensioniImmagine(src) {
  return new Promise((ok) => {
    if (typeof Image === "undefined") return ok({ w: 300, h: 120 });
    const i = new Image();
    i.onload = () => ok({ w: i.naturalWidth || 300, h: i.naturalHeight || 120 });
    i.onerror = () => ok({ w: 300, h: 120 });
    i.src = src;
  });
}

// tutti i fogli come righe di valori semplici (per importare prezzari da Excel)
export async function leggiFogli(buf) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  return wb.worksheets.filter((w) => w.state === "visible").map((w) => {
    const righe = [];
    w.eachRow({ includeEmpty: false }, (row) => {
      const r = [];
      row.eachCell({ includeEmpty: true }, (cell, k) => {
        let v = cell.value;
        if (v && typeof v === "object") v = v.result ?? v.text ?? (v.richText ? v.richText.map((t) => t.text).join("") : "");
        r[k - 1] = v ?? "";
      });
      righe.push(Array.from(r, (x) => x ?? ""));
    });
    return { nome: w.name, righe };
  });
}
