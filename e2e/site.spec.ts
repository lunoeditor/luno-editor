import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

test.use({ baseURL: 'http://localhost:5191' });

const pages = ['index.html', 'docs.html', 'api.html'];

async function open(page: Page, path: string) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
  await page.goto(`/${path}`);
  await page.locator('.luno-content').first().waitFor();
  return errors;
}

for (const path of pages) {
  test(`${path} loads cleanly and does not scroll sideways`, async ({ page }) => {
    const errors = await open(page, path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });

  for (const scheme of ['light', 'dark'] as const) {
    test(`${path} has no axe violations in ${scheme} mode`, async ({ page }) => {
      test.slow(); // long pages
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, path);
      // The editor's own content is covered by accessibility.spec.ts, and the sample shows colored text.
      const { violations } = await new AxeBuilder({ page }).exclude('.luno-content').analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
    });
  }
}

test('every link within the site leads somewhere', async ({ page }) => {
  const anchors = new Map<string, Set<string>>();
  const links: string[] = [];
  for (const path of pages) {
    await open(page, path);
    anchors.set(`/${path}`, new Set(await page.locator('[id]').evaluateAll((all) => all.map((e) => e.id))));
    links.push(...(await page.locator('a[href]').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href))));
    const index: { href: string }[] = JSON.parse((await page.locator('#search-index').textContent())!);
    links.push(...index.map((entry) => new URL(entry.href, page.url()).href));
  }
  const broken = links
    .map((link) => new URL(link))
    .filter((url) => url.host === 'localhost:5191')
    .filter((url) => !anchors.has(url.pathname) || (url.hash && !anchors.get(url.pathname)!.has(url.hash.slice(1))))
    .map((url) => url.pathname + url.hash);
  expect([...new Set(broken)]).toEqual([]);
});

test('the playground follows its controls', async ({ page }) => {
  await open(page, 'index.html');
  const output = page.locator('#output');
  await page.locator('#theme').selectOption('forest');
  await expect(page.locator('#editor-host [data-luno-theme="forest"]')).toBeVisible();
  await expect(output).toContainText("theme: 'forest'");
  await page.locator('#type').selectOption('balloon');
  await expect(output).toContainText("type: 'balloon'");
  await page.getByRole('button', { name: 'page.md', exact: true }).click();
  await expect(output).toContainText('# Welcome to Luno Editor');
  await page.locator('.shelf').getByRole('button', { name: 'Sakura' }).click();
  await expect(page.locator('#theme-stage [data-luno-theme="sakura"]')).toBeVisible();
  await expect(page.locator('#theme')).toHaveValue('sakura');
  await expect(page.locator('.dialects')).toContainText('v-model');
  await page.getByRole('button', { name: 'pnpm', exact: true }).click();
  await expect(page.locator('#install')).toHaveText('pnpm add luno-editor');
});

test('the sky moves, answers the pointer and can be paused', async ({ page }) => {
  await open(page, 'index.html');
  const picture = () => page.locator('.sky').evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  const first = await picture();
  await expect.poll(picture).not.toBe(first);
  await page.getByRole('button', { name: 'Pause animation' }).click();
  const paused = await picture();
  await page.waitForTimeout(300);
  expect(await picture()).toBe(paused);
  await page.getByRole('button', { name: 'Play animation' }).click();
  await page.locator('.hero').click({ position: { x: 40, y: 200 } });
  await expect.poll(picture).not.toBe(paused);
});

test('the sky stays still for those who ask for less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'index.html');
  await expect(page.getByRole('button', { name: 'Play animation' })).toBeVisible();
});

test('search opens a result', async ({ page }) => {
  await open(page, 'docs.html');
  await page.locator('#search-open').click();
  await page.locator('#search input').fill('getMarkdown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/api\.html#getMarkdown$/);
});

test('a linked section is at the top once the examples are built', async ({ page }) => {
  await open(page, 'docs.html#plugins');
  await expect.poll(() => page.locator('#plugins').evaluate((e) => Math.round(e.getBoundingClientRect().top))).toBeLessThan(130);
  expect(await page.locator('#plugins').evaluate((e) => e.getBoundingClientRect().top)).toBeGreaterThanOrEqual(0);
});

test('a command can be tried from the reference', async ({ page }) => {
  await open(page, 'api.html');
  await page.getByRole('button', { name: 'Try table', exact: true }).click();
  await expect(page.locator('#command-editor table')).toBeVisible();
  await expect(page.locator('#command-result')).toContainText('→ true');
});
