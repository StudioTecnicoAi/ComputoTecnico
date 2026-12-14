// Fixture comuni: nessuna richiesta verso altri siti (l'app deve funzionare tutta in locale)
// e un errore JavaScript nella pagina fa fallire il test.
import { test as base, expect } from "@playwright/test";

export const test = base.extend({
  page: async ({ page }, usa) => {
    const errori = [];
    page.on("pageerror", (e) => errori.push(e.message));
    await page.route(/^https?:\/\/(?!localhost[:/])/, (route) => route.abort());
    await usa(page);
    expect(errori, "errori JavaScript nella pagina").toEqual([]);
  },
});

export { expect };
