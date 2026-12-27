// Nel programma per computer (ponte window.ctDesktop finto): introduzione del primo avvio con un computo di esempio
// che non si salva da nessuna parte, e riquadro «Novità» dopo un aggiornamento. Solo dati fittizi.
import { readFileSync } from "node:fs";
import { test, expect } from "./fixture.mjs";

const VERSIONE = JSON.parse(readFileSync("package.json", "utf8")).version;

async function programma(page, recenti = []) {
  await page.addInitScript((recenti) => {
    const niente = () => () => {};
    window.prova = { salvati: 0 };
    window.ctDesktop = {
      piattaforma: "win32", versione: async () => "0.0.0", onAggiornamento: niente, verificaAggiornamenti: async () => ({}),
      salvaComputo: async () => { window.prova.salvati++; return { ok: true, percorso: "C:\\finta\\a.computo.json", nome: "a.computo.json" }; },
      computi: { elenco: async () => recenti, registra: async () => ({}), leggi: async () => ({}), togli: async () => ({}), cestina: async () => ({}) },
      prezzari: { elenco: async () => [], onCambio: niente },
      mcp: { registra: () => {}, onChiamata: niente, onAttivita: niente, info: async () => ({}) },
      account: { stato: async () => ({ ok: true, dati: { collegato: false } }), regionali: async () => ({ ok: true, dati: [] }), richiesta: async () => ({ ok: false }) },
    };
  }, recenti);
}
const RECENTE = { percorso: "C:\\finta\\rossi.computo.json", nome: "rossi.computo.json", oggetto: "Casa Rossi", totale: 1000, esiste: true, aperto: "2026-12-20T08:00:00.000Z" };
const intro = (page) => page.locator(".intro");
const novita = (page) => page.getByRole("dialog", { name: "Novità di ComputoTecnico" });

async function finoInFondo(page) {
  for (let k = 1; k <= 5; k++) {
    await expect(intro(page).getByText(`Introduzione · ${k} di 5`)).toBeVisible();
    await expect(page.locator(".intro-evidenzia")).toHaveCount(1);
    await expect(intro(page).getByText("Il riquadro non è su questa pagina")).toHaveCount(0);
    if (process.env.FOTO) { await page.waitForTimeout(600); await page.screenshot({ path: `${process.env.FOTO}/ct-${page.viewportSize().width}-intro-${k}.png` }); }
    if (k === 4) await expect(page.locator(".col-disegno option", { hasText: "pianta-esempio" }).first()).toBeAttached();
    if (k < 5) await intro(page).getByRole("button", { name: "Avanti" }).click();
  }
}

test("primo avvio: cinque passaggi, poi si toglie l'esempio e non resta niente", async ({ page }) => {
  await programma(page);
  await page.goto("/");
  await finoInFondo(page);
  await intro(page).getByRole("button", { name: "Togli il computo di esempio" }).click();
  await expect(page.getByRole("heading", { name: "I miei computi" })).toBeVisible();
  await page.waitForTimeout(1500); // la bozza si scrive dopo 1,2 secondi
  expect(await page.evaluate(() => [window.prova.salvati, !!window.__ctDaSalvare])).toEqual([0, false]);
  await page.reload();
  await page.waitForTimeout(1200);
  await expect(intro(page)).toHaveCount(0);
  await expect(novita(page)).toHaveCount(0);
  await expect(page.getByText("Famiglia Rossi")).toHaveCount(0);
});

test("saltata a metà: si torna a «I miei computi» senza l'esempio, e si può rivedere", async ({ page }) => {
  await programma(page);
  await page.goto("/");
  await intro(page).getByRole("button", { name: "Avanti" }).click();
  await expect(page.getByText(/Famiglia Rossi/).first()).toBeVisible();
  await intro(page).getByRole("button", { name: "Salta l'introduzione" }).click();
  await expect(page.getByRole("heading", { name: "I miei computi" })).toBeVisible();
  await page.getByRole("button", { name: "Rivedi l'introduzione" }).click();
  await finoInFondo(page);
  await intro(page).getByRole("button", { name: "Tienilo per provare" }).click();
  await expect(page.getByText(/Famiglia Rossi/).first()).toBeVisible();
  expect(await page.evaluate(() => window.prova.salvati)).toBe(0);
});

test("chi ha già dei computi vede le novità, una volta sola", async ({ page }) => {
  await programma(page, [RECENTE]);
  await page.goto("/");
  await expect(novita(page).getByText("Versione " + VERSIONE)).toBeVisible();
  await expect(intro(page)).toHaveCount(0);
  if (process.env.FOTO) await page.screenshot({ path: `${process.env.FOTO}/ct-${page.viewportSize().width}-novita.png` });
  await novita(page).getByRole("button", { name: "Ho letto" }).click();
  await page.reload();
  await page.waitForTimeout(1200);
  await expect(novita(page)).toHaveCount(0);
  await page.keyboard.press("F1");
  await page.getByRole("button", { name: "Novità", exact: true }).click();
  await expect(novita(page)).toBeVisible();
});
