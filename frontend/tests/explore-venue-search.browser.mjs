// Isolated API fixtures; never writes accounts, events, or venue data.
import { createRequire } from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require = createRequire(path.join(process.env.RUNTIME_NODE_MODULES, 'package.json'));
const { chromium } = require('playwright');
const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem('77gira.has_seen_onboarding', 'true'));
  let fail = false;
  let publicRequests = 0;
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/venues')) {
      assert.equal(url.searchParams.get('scope'), 'public');
      if (!url.searchParams.has('region')) publicRequests++;
      return route.fulfill(fail ? { status: 503, json: { message: 'test unavailable' } } : { json: { items: [
        { id: 'public-77', name: 'Casa 77', neighborhood: 'Centro', city: 'São Paulo', eventsCount: 0 },
        { id: 'public-accent', name: 'São João', neighborhood: 'Bela Vista', city: 'São Paulo', eventsCount: 0 }
      ] } });
    }
    return route.fulfill({ json: { items: [] } });
  });
  await page.goto(`${process.env.TEST_BASE_URL || 'http://127.0.0.1:5176'}/explore`);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  const input = page.getByRole('searchbox', { name: 'Buscar uma casa' });
  await input.waitFor();
  const prefs = await page.evaluate(() => localStorage.getItem('napalma:explore:prefs'));
  await input.fill('77');
  const result = page.getByRole('link', { name: 'Casa 77 Centro · São Paulo' });
  await result.waitFor();
  await input.press('Enter');
  assert(page.url().endsWith('/explore'));
  assert.equal(await page.evaluate(() => localStorage.getItem('napalma:explore:prefs')), prefs);
  await input.fill('sao joao');
  await page.getByRole('link', { name: 'São João Bela Vista · São Paulo' }).waitFor();
  await input.fill('inexistente');
  await page.getByText('Nenhuma casa encontrada', { exact: true }).waitFor();
  await input.fill('77');
  await result.waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.screenshot({ path: path.join(process.env.TEMP, '77gira-venue-search-mobile.png'), fullPage: true });
  await page.getByRole('button', { name: 'Fechar', exact: true }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('napalma:explore:prefs')), prefs);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  assert.equal(await input.inputValue(), '');
  fail = true;
  await input.fill('77');
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).waitFor();
  assert.equal(await page.locator('.explore-venue-results a').count(), 0);
  fail = false;
  await page.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
  await result.waitFor();
  await result.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL('**/venues/public-77');
  assert.equal(await page.getByRole('dialog', { name: 'Filtros' }).count(), 0);
  assert(publicRequests > 0);
  assert.deepEqual(errors, []);
  console.log('PASS: public houses without events, accents, unchanged feed, Enter, empty/error/retry, mobile and profile navigation');
} finally { await browser.close(); }
