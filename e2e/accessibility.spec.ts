import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { LunoOptions } from '../src';

const content = (page: Page) => page.locator('.luno-content');

async function scan(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await content(page).waitFor();
});

test.describe('axe finds no violations', () => {
  const states: [string, LunoOptions, ((page: Page) => Promise<void>)?][] = [
    ['in the classic editor', {}],
    ['with rich content', { data: '<ul class="luno-todo-list"><li class="luno-todo-item"><div><p>task</p></div></li></ul><table><tbody><tr><th><p>a</p></th></tr></tbody></table><pre><code>x</code></pre>' }],
    ['with the slash menu open', { data: '<p></p>' }, async (page) => {
      await content(page).locator('p').click();
      await page.keyboard.type('/');
      await page.locator('.luno-option').first().waitFor();
    }],
    ['with find and replace open', {}, async (page) => {
      await page.evaluate(() => window.editor.openFind());
    }],
    ['with the link form open', {}, async (page) => {
      await content(page).locator('p').selectText();
      await page.evaluate(() => window.editor.openLinkDialog());
    }],
    ['in the balloon editor with text selected', { type: 'balloon' }, async (page) => {
      await content(page).locator('p').click();
      await content(page).locator('p').selectText();
      await page.locator('.luno-balloon').waitFor();
    }],
    ['in the source view', {}, async (page) => {
      await page.evaluate(() => window.editor.toggleSource());
    }],
  ];

  for (const [name, options, prepare] of states) {
    test(name, async ({ page }) => {
      test.slow(); // axe is slow in Firefox
      await page.evaluate((o) => window.make(o as LunoOptions), options as object);
      await prepare?.(page);
      expect(await scan(page)).toEqual([]);
    });
  }
});

test.describe('keyboard only', () => {
  test.skip(({ isMobile }) => isMobile, 'needs a hardware keyboard');

  test('reaches the toolbar, moves along it and returns', async ({ page }) => {
    await content(page).locator('p').click();
    await page.keyboard.press('Alt+F10');
    const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName);
    expect(await page.evaluate(() => !!document.activeElement?.closest('.luno-toolbar'))).toBe(true);
    const first = await focused();
    await page.keyboard.press('ArrowRight');
    expect(await focused()).not.toBe(first);
    await page.keyboard.press('Escape');
    await expect(content(page)).toBeFocused();
  });

  test('closes a dialog with Escape and returns focus to the text', async ({ page }) => {
    await content(page).locator('p').click();
    await page.evaluate(() => window.editor.openFind());
    await page.keyboard.press('Escape');
    await expect(page.locator('.luno-find')).toBeHidden();
    await expect(content(page)).toBeFocused();
  });
});

test.describe('touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone profiles only');

  test('taps into the text, types and formats', async ({ page }) => {
    await content(page).locator('p').tap();
    await page.keyboard.press('End');
    await page.keyboard.type('!');
    await content(page).locator('p').selectText();
    await page.getByRole('button', { name: 'Bold', exact: true }).tap();
    expect(await page.evaluate(() => window.editor.getData())).toContain('<strong>');
  });

  test('keeps controls large enough to tap and the page from scrolling sideways', async ({ page }) => {
    const sizes = await page.locator('.luno-toolbar button:visible').evaluateAll((buttons) =>
      buttons.map((b) => Math.min(b.getBoundingClientRect().width, b.getBoundingClientRect().height)),
    );
    // WCAG 2.2 target size (minimum).
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(24);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });
});

test('accepts Vietnamese from an input method', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'composition can only be driven through Chromium');
  await page.evaluate(() => window.make({ data: '<p></p>' }));
  await content(page).locator('p').click();
  const session = await page.context().newCDPSession(page);
  // The way Telex composes "Việt ": each key rewrites the syllable being built.
  for (const text of ['V', 'Vi', 'Vie', 'Viê', 'Viêt', 'Việt']) {
    await session.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  }
  await session.send('Input.insertText', { text: 'Việt' });
  await page.keyboard.type(' Nam');
  await expect(content(page)).toHaveText('Việt Nam');
  expect(await page.evaluate(() => window.editor.getData())).toBe('<p>Việt Nam</p>');
});
