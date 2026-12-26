// Difetti trovati provando il programma da geometra (dicembre 2026). Solo dati fittizi.
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixture.mjs";
import { generaExcel } from "../../app/src/esporta/excel.js";
import { ASPETTO_BASE } from "../../app/src/esporta/modello.js";
import ExcelJS from "exceljs";

const ESEMPIO = "docs/esempio/appartamento-rossi.computo.json";
const totale = (page) => page.locator(".col-computo").getByText(/^€\s/).first();
const nuovaVoce = async (page) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuovo computo" }).click();
  await page.getByRole("button", { name: "Voci", exact: true }).click();
  await page.getByRole("button", { name: "+ Nuova voce" }).click();
};

test("la bozza di un computo mai salvato si riprende, e non sovrascrive il computo aperto dopo", async ({ page, isMobile }) => {
  test.skip(isMobile, "la bozza automatica è del programma desktop");
  // finto programma desktop: stesse funzioni di desktop/preload.cjs, con un computo già salvato sul disco
  const esempio = await readFile(ESEMPIO, "utf8");
  const salvati = [];
  await page.exposeFunction("segnaSalvato", (x) => salvati.push(x));
  await page.addInitScript((testo) => {
    const niente = () => () => {};
    window.ctDesktop = {
      salvaComputo: async (x) => { await window.segnaSalvato(JSON.stringify(x)); return { ok: true, percorso: "/prova/rossi.computo.json", nome: "rossi.computo.json" }; },
      verificaAggiornamenti: async () => null, versione: async () => "0", onAggiornamento: niente,
      computi: {
        elenco: async () => [{ percorso: "/prova/rossi.computo.json", nome: "rossi.computo.json", oggetto: "Casa Rossi salvata", totale: 1, voci: 1, esiste: true }],
        leggi: async () => ({ nome: "rossi.computo.json", dati: new TextEncoder().encode(testo).buffer }), registra: async () => true,
      },
      prezzari: { elenco: async () => [], onCambio: niente },
      mcp: { registra: () => {}, onChiamata: niente, onAttivita: niente, info: async () => ({}) },
    };
  }, esempio);
  await nuovaVoce(page);
  await page.getByLabel("Prezzo €").fill("125,50");
  await expect(totale(page)).toHaveText(/125,50/);
  await page.waitForTimeout(1500); // la bozza si scrive dopo 1,2 secondi
  await page.reload();
  await page.getByRole("button", { name: "Riprendi", exact: true }).click();
  await expect(totale(page)).toHaveText(/125,50/);
  // la bozza si scarta e si apre il computo salvato: deve restare il suo
  await page.getByRole("button", { name: "Chiudi", exact: true }).click();
  await page.getByRole("button", { name: "Scarta modifiche" }).click();
  await page.getByText("Casa Rossi salvata").first().click();
  await expect(page.getByText(/Famiglia Rossi · Comune di Verona/)).toBeVisible();
  await expect(totale(page)).toHaveText(/10.111,71/);
  expect(salvati.filter((x) => !x.includes("Famiglia Rossi"))).toEqual([]);
});

test("una misura che non si legge è segnalata e non conta", async ({ page }) => {
  await nuovaVoce(page);
  await page.getByLabel("Prezzo €").fill("10");
  await expect(totale(page)).toHaveText(/10,00/);
  const lung = page.getByLabel("lung", { exact: true });
  await lung.fill("abc");
  await expect(page.getByText("«abc» non è un numero. La riga non entra nel totale.")).toBeVisible();
  await expect(page.getByText("1 misura da correggere")).toBeVisible();
  await expect(totale(page)).toHaveText(/0,00/);
  await lung.fill("1.250");
  await expect(page.getByText(/può essere 1250 o 1,25/)).toBeVisible();
  await lung.fill("1.250,50");
  await expect(page.locator(".misura-err")).toHaveCount(0);
  await expect(totale(page)).toHaveText(/12.505,00/);
});

test("prezzo: si incolla «€ 14,50», «1.250» vale 1250 e un testo sbagliato non cancella il prezzo", async ({ page }) => {
  await nuovaVoce(page);
  const p = page.getByLabel("Prezzo €");
  await p.fill("€ 14,50");
  await expect(totale(page)).toHaveText(/14,50/);
  await p.fill("1.250");
  await expect(totale(page)).toHaveText(/1.250,00/);
  await p.fill("abc");
  await expect(p).toHaveClass(/invalido/);
  await p.press("Tab");
  await expect(p).toHaveValue(/1.250,00/);
  await expect(totale(page)).toHaveText(/1.250,00/);
});

test("un Excel modificato si riapre con le modifiche, che si possono ignorare", async ({ page }) => {
  const c = { intestazione: { oggetto: "Bagno Mario Rossi" }, voci: [{ id: "v1", cat: "MURATURE", descrizione: "Tramezzo", um: "mq", prezzo: 18.35, misure: [{ desc: "bagno", par: 1, lung: 10 }] }] };
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await generaExcel(c, ASPETTO_BASE)).xlsx);
  const ws = wb.getWorksheet("Computo");
  ws.eachRow((r) => r.eachCell((x) => { if (x.value === 18.35) x.value = 30; }));
  await page.goto("/");
  await page.locator('input[type=file][accept*=".xlsx"]').first().setInputFiles({ name: "bagno.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(await wb.xlsx.writeBuffer()) });
  await expect(page.getByText("voce 1: prezzo 18,35 → 30,00")).toBeVisible();
  await expect(totale(page)).toHaveText(/300,00/);
  await page.getByRole("button", { name: "Ignora le modifiche" }).click();
  await expect(totale(page)).toHaveText(/183,50/);
});
