import { expect, test, type Page } from '@playwright/test';
import type { LunoOptions } from '../src';

const content = (page: Page) => page.locator('.luno-content');
const data = (page: Page) => page.evaluate(() => window.editor.getData());

async function make(page: Page, options: LunoOptions = {}) {
  await page.evaluate((o) => window.make(o as LunoOptions), options as object);
}

/** Focuses the editor with the cursor at the end. */
async function end(page: Page) {
  await page.evaluate(() => {
    const { view } = window.editor;
    const Selection = view.state.selection.constructor as unknown as { atEnd(doc: unknown): never };
    view.focus();
    view.dispatch(view.state.tr.setSelection(Selection.atEnd(view.state.doc)));
  });
}

let errors: string[];

test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('/');
  await content(page).waitFor();
});

test.afterEach(() => expect(errors).toEqual([]));

test('types text with accents and applies Markdown shortcuts', async ({ page }) => {
  await end(page);
  await page.keyboard.press('Enter');
  await page.keyboard.type('## Tiêu đề');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- một **đậm**');
  expect(await data(page)).toBe('<p>Hello world</p><h2>Tiêu đề</h2><ul><li><p>một <strong>đậm</strong></p></li></ul>');
});

test('formats from the toolbar, then undoes and redoes', async ({ page }) => {
  await content(page).locator('p').selectText();
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  expect(await data(page)).toBe('<p><strong>Hello world</strong></p>');
  await page.getByRole('button', { name: 'Undo' }).click();
  expect(await data(page)).toBe('<p>Hello world</p>');
  await page.getByRole('button', { name: 'Redo' }).click();
  expect(await data(page)).toBe('<p><strong>Hello world</strong></p>');
});

test('inserts blocks and mentions from the menus', async ({ page }) => {
  await end(page);
  await page.keyboard.press('Enter');
  await page.keyboard.type('/heading');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Plan');
  await page.keyboard.press('Enter');
  await page.keyboard.type('@ma');
  await expect(page.getByRole('option', { name: 'Maya' })).toBeVisible();
  await page.keyboard.press('Enter');
  const html = await data(page);
  expect(html).toContain('<h1>Plan</h1>');
  expect(html).toContain('data-mention-id="Maya"');
});

test('edits a table', async ({ page }) => {
  await make(page, { data: '<table><tbody><tr><td><p>a</p></td><td><p>b</p></td></tr></tbody></table>' });
  await content(page).locator('td').first().click();
  await page.getByRole('button', { name: '+ Row below' }).click();
  await expect(content(page).locator('tr')).toHaveCount(2);
});

test('selects and sizes an image', async ({ page }) => {
  await page.evaluate(() => window.editor.setData(`<img src="${window.PIXEL}" alt="x">`));
  await content(page).locator('img').click();
  await page.getByRole('button', { name: '50%' }).click();
  expect(await data(page)).toContain('width: 50%');
});

test('finds and replaces', async ({ page }) => {
  await page.evaluate(() => window.editor.openFind());
  await page.getByPlaceholder('Find').fill('world');
  await page.getByPlaceholder('Replace with').fill('there');
  await page.getByRole('button', { name: 'Replace all' }).click();
  expect(await data(page)).toBe('<p>Hello there</p>');
});

test('round-trips the HTML source view', async ({ page }) => {
  await page.getByRole('button', { name: 'HTML source' }).click();
  await page.locator('textarea.luno-source').fill('<h2>From source</h2>');
  await page.getByRole('button', { name: 'HTML source' }).click();
  expect(await data(page)).toBe('<h2>From source</h2>');
});

test('cleans pasted HTML', async ({ page }) => {
  await end(page);
  await page.evaluate(() => {
    window.editor.view.pasteHTML('<p><b style="font-weight:normal">plain</b><img src=x onerror="window.hacked=1"></p>');
  });
  expect(await data(page)).not.toContain('onerror');
  expect(await page.evaluate(() => (window as { hacked?: number }).hacked)).toBeUndefined();
});

for (const type of ['classic', 'inline', 'balloon'] as const) {
  test(`lays out the ${type} editor inside the page`, async ({ page }) => {
    await make(page, { type });
    await content(page).locator('p').click();
    await content(page).locator('p').selectText();
    if (type === 'balloon') await expect(page.locator('.luno-balloon')).toBeVisible();
    else await expect(page.locator('.luno-toolbar')).toBeVisible();

    const layout = await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      return {
        position: getComputedStyle(document.querySelector('.luno')!).position,
        editor: box('.luno').width,
        host: box('#host').width,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    expect(layout.position).not.toBe('absolute');
    expect(layout.editor).toBeCloseTo(layout.host, 0);
    expect(layout.overflow).toBeLessThanOrEqual(0);
  });
}

test('leaves no listeners on the document after being destroyed', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'listeners can only be listed through Chromium');
  const session = await page.context().newCDPSession(page);
  const count = async () => {
    const { result } = await session.send('Runtime.evaluate', { expression: 'document' });
    const { listeners } = await session.send('DOMDebugger.getEventListeners', { objectId: result.objectId! });
    return listeners.length;
  };
  // A rule at the start of the document is selected as a block.
  const recreate = () =>
    page.evaluate(() => {
      for (let i = 0; i < 5; i++) {
        window.make({ data: '<hr><p>a</p>' });
        window.editor.focus();
      }
      window.make();
    });
  await recreate();
  const before = await count();
  await recreate();
  expect(await count()).toBe(before);
});
