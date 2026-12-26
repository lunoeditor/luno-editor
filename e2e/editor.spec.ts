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

test.describe('narrow screens', () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test('keeps the toolbar on one row, with every button reachable', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch screens only');
    // Inside a flex row, the way many layouts hold an editor.
    await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('#host')!;
      host.parentElement!.style.display = 'flex';
      host.parentElement!.style.flexDirection = 'column';
      host.style.alignSelf = 'stretch';
      document.querySelector<HTMLElement>('main h1')!.remove();
      host.parentElement!.style.flexDirection = 'row';
      host.style.flex = '1';
    });
    const toolbar = page.locator('.luno-toolbar');
    const layout = await toolbar.evaluate((el) => ({
      rows: new Set([...el.children].map((c) => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2))).size,
      scrolls: el.scrollWidth > el.clientWidth,
      firstOffset: el.firstElementChild!.getBoundingClientRect().left - el.getBoundingClientRect().left,
      pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    expect(layout.rows).toBe(1);
    expect(layout.scrolls).toBe(true);
    expect(layout.firstOffset).toBeGreaterThanOrEqual(0);
    expect(layout.pageOverflow).toBeLessThanOrEqual(0);

    // The last button is off screen until scrolled to, then works.
    const last = page.getByRole('button', { name: 'Full screen' });
    await last.click();
    await expect(page.locator('.luno')).toHaveClass(/luno-fullscreen/);
  });

  test('wraps the toolbar for a mouse, which cannot swipe', async ({ page, isMobile }) => {
    test.skip(!!isMobile, 'mouse only');
    expect(await page.locator('.luno-toolbar').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test('opens a dialog from a scrolled button inside the screen', async ({ page }) => {
    await page.getByRole('button', { name: 'Table', exact: true }).click();
    const box = (await page.locator('.luno-popover').boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
  });
});

test('works inside a form, on its textarea', async ({ page }) => {
  await page.evaluate(() => {
    window.editor.destroy();
    document.body.innerHTML = '<form><label for="body">Message</label><textarea id="body" name="body">&lt;p&gt;hello world&lt;/p&gt;</textarea><button>Send</button></form>';
    const sent: string[] = [];
    Object.assign(window, { sent });
    document.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      sent.push(String(new FormData(event.target as HTMLFormElement).get('body')));
    });
    window.editor = new (window.editor.constructor as typeof import('../src').LunoEditor)('#body');
  });
  const content = page.getByRole('textbox', { name: 'Message' });
  await expect(content).toHaveText('hello world');
  await expect(page.locator('#body')).toBeHidden();
  await content.click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');

  // Neither the link dialog nor find may submit the page's form.
  await page.evaluate(() => {
    window.editor.execute('selectAll');
    window.editor.openLinkDialog();
  });
  await page.locator('.luno-popover input[type="text"]').first().fill('https://example.com');
  await page.keyboard.press('Enter');
  await page.evaluate(() => window.editor.openFind());
  await page.locator('.luno-find input[type="text"]').nth(1).press('Enter');
  expect(await page.evaluate(() => (window as unknown as { sent: string[] }).sent)).toEqual([]);

  await page.getByRole('button', { name: 'Send' }).click();
  const sent = await page.evaluate(() => (window as unknown as { sent: string[] }).sent);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toContain('href="https://example.com"');
  expect(sent[0]).toContain('hello world!');
});
