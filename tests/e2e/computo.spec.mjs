// ComputoTecnico nel browser (versione web di dist/): nuovo computo, apertura del file di esempio,
// esportazione JSON e apertura di un DXF. Solo dati fittizi (docs/esempio).
import { readFile } from "node:fs/promises";
import { test, expect } from "./fixture.mjs";

const ESEMPIO = "docs/esempio/appartamento-rossi.computo.json";
const DXF = "docs/esempio/pianta-esempio.dxf";
const totale = (page) => page.locator(".col-computo").getByText(/^€\s/).first();

test("si apre con la pagina iniziale", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Computi con misure da disegno")).toBeVisible();
  await expect(page.getByRole("button", { name: "Nuovo computo" })).toBeVisible();
});

test("nuovo computo: una voce con prezzo fa il totale", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nuovo computo" }).click();
  await expect(totale(page)).toHaveText(/0,00/);
  await page.getByRole("button", { name: "Voci", exact: true }).click();
  await page.getByRole("button", { name: "+ Nuova voce" }).click();
  await page.getByLabel("Prezzo €").fill("125,50");
  await page.getByLabel("Prezzo €").press("Tab");
  await expect(totale(page)).toHaveText(/125,50/);
});

test("apre il computo di esempio con voci e totale", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type=file][accept*=".json"]').first().setInputFiles(ESEMPIO);
  await expect(page.getByText(/Famiglia Rossi · Comune di Verona/)).toBeVisible();
  await expect(totale(page)).toHaveText(/10.111,71/);
  await expect(page.getByText(/Demolizione parziale o totale di pavimenti/).first()).toBeVisible();
});

test("esporta il computo in JSON con gli stessi dati", async ({ page }) => {
  // nella versione web i file passano da window.claude.use("downloads"), come nell'artifact: qui lo simuliamo
  await page.addInitScript(() => {
    window.__scaricati = [];
    window.claude = {
      use: async (nome) => {
        if (nome === "downloads") return { save: async ({ filename, data }) => window.__scaricati.push({ filename, testo: await data.text() }) };
        throw Object.assign(new Error("non disponibile"), { code: "not_granted" });
      },
    };
  });
  await page.goto("/");
  await page.locator('input[type=file][accept*=".json"]').first().setInputFiles(ESEMPIO);
  await expect(page.getByText(/Famiglia Rossi/)).toBeVisible();
  await page.getByRole("button", { name: "JSON", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__scaricati.length)).toBe(1);
  const [file] = await page.evaluate(() => window.__scaricati);
  expect(file.filename).toMatch(/\.json$/);
  const dati = JSON.parse(file.testo);
  const originale = JSON.parse(await readFile(ESEMPIO, "utf8"));
  expect(dati.intestazione.committente).toBe(originale.intestazione.committente);
  expect(file.testo).toContain("Demolizione parziale o totale di pavimenti");
});

test("apre la pianta DXF di esempio e chiede la scala", async ({ page, isMobile }) => {
  test.skip(isMobile, "il pannello disegno affiancato è per lo schermo del computer");
  await page.goto("/");
  await page.getByRole("button", { name: "Nuovo computo" }).click();
  await page.locator(".col-disegno input[type=file]").first().setInputFiles(DXF);
  await expect(page.getByText("Scala del disegno")).toBeVisible();
  await page.getByRole("button", { name: "Conferma" }).click();
  await expect(page.getByText(/94 entità/).first()).toBeVisible();
});

test("la guida si apre col tasto e con F1, cerca e si chiude con Esc", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Guida", exact: true }).click();
  const guida = page.getByRole("dialog", { name: /Guida di ComputoTecnico/ });
  await expect(guida).toBeVisible();
  await expect(guida.locator("h3")).toHaveText("Cosa fa il programma");
  await guida.getByRole("searchbox", { name: "Cerca nella guida" }).fill("nuovo sal");
  await guida.getByRole("button", { name: /^SAL/ }).click();
  await expect(guida.locator("h3")).toHaveText("SAL");
  await page.keyboard.press("Escape");
  await expect(guida).toHaveCount(0);
  await page.keyboard.press("F1");
  await expect(guida).toBeVisible();
});

test("disegno e prezzario in una finestra separata, poi di nuovo insieme", async ({ page, isMobile }) => {
  test.skip(isMobile, "la finestra separata è per chi ha due schermi");
  await page.goto("/");
  await page.getByRole("button", { name: "Nuovo computo" }).click();
  await page.locator(".col-disegno input[type=file]").first().setInputFiles(DXF);
  await page.locator(".chiedi-scala").getByRole("button", { name: "Conferma" }).click();
  const [finestra] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: /Finestra separata/ }).click()]);
  // nella principale resta il computo; nella separata il disegno, con lo stesso computo
  await expect(page.locator(".col-disegno")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Riporta qui disegno e prezzario" })).toBeVisible();
  await expect(finestra.locator("canvas.dwg-canvas")).toBeVisible();
  await expect(finestra.getByText("pianta-esempio.dxf").first()).toBeAttached();
  await page.locator("h1 input").first().fill("Casa Rossi");
  await expect(finestra).toHaveTitle(/^Casa Rossi · Disegno e prezzario/);
  // i tasti degli strumenti funzionano anche nella finestra separata
  const area = finestra.locator('button.str[title^="Area"]');
  await area.click();
  await expect(area).toHaveAttribute("aria-pressed", "true");
  // chiudendola, disegno e prezzario tornano nella principale
  await finestra.close();
  await expect(page.getByRole("button", { name: /Finestra separata/ })).toBeVisible();
  await expect(page.locator(".col-disegno canvas.dwg-canvas")).toBeVisible();
});

test("un DXF trascinato sul pannello Disegno si apre", async ({ page, isMobile }) => {
  test.skip(isMobile, "su telefono non si trascinano file");
  await page.goto("/");
  await page.getByRole("button", { name: "Nuovo computo" }).click();
  const dati = (await readFile(DXF)).toString("base64");
  const trasferimento = await page.evaluateHandle((b64) => {
    const u = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([u], "pianta-esempio.dxf"));
    return dt;
  }, dati);
  const area = page.locator(".dwg-area");
  await area.dispatchEvent("dragover", { dataTransfer: trasferimento });
  await expect(page.locator(".dwg-vuoto.area-trascina.attiva")).toBeVisible();
  await area.dispatchEvent("drop", { dataTransfer: trasferimento });
  await expect(page.locator(".chiedi-scala")).toBeVisible();
});
