import { TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LunoEditor, type LunoOptions, markdownToHTML, parseHTML, schema, serializeHTML } from '../src';
import { cleanPastedHTML } from '../src/paste';
import { getSearch, replaceAll, setSearch } from '../src/plugins/search';

let editor: LunoEditor;

function make(data = '', options: LunoOptions = {}) {
  const host = document.body.appendChild(document.createElement('div'));
  editor = new LunoEditor(host, { data, ...options });
  return editor;
}

afterEach(() => {
  editor?.destroy();
  document.body.innerHTML = '';
});

/** Types one character at a time, so input rules run as they would for a person. */
function type(text: string) {
  for (const char of text) {
    const { view } = editor;
    const { from, to } = view.state.selection;
    const insert = () => view.state.tr.insertText(char, from, to);
    if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, char, insert))) view.dispatch(insert());
  }
}

function select(from: number, to = from) {
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, from, to)));
}

const roundTrip = (html: string) => serializeHTML(parseHTML(html, schema));

describe('HTML', () => {
  it.each([
    '<h2 style="text-align: center;">Title</h2>',
    '<p><strong>bold</strong> <em>italic</em> <u>under</u> <s>gone</s> <sub>2</sub> <code>x</code></p>',
    '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">link</a></p>',
    '<p><span style="color: rgb(229, 57, 53);">red</span> <mark style="background-color: rgb(253, 216, 53);">mark</mark></p>',
    '<blockquote><p>quote</p></blockquote>',
    '<pre data-language="js"><code class="language-js">const a = 1;\nconst b = 2;</code></pre>',
    '<ol start="3"><li><p>three</p></li></ol>',
    '<ul class="luno-todo-list"><li class="luno-todo-item" data-checked="true"><input type="checkbox" disabled="disabled" checked="checked"><div><p>done</p></div></li></ul>',
    '<figure class="luno-image luno-image-left" style="width: 50%;"><img src="https://example.com/a.png" alt="A"><figcaption>Caption</figcaption></figure>',
    '<hr><div class="luno-page-break" style="break-after: page;"></div><p><a class="luno-bookmark" id="top"></a>x</p>',
    '<p><span class="luno-mention" data-mention-id="u1">@Ann</span> hi</p>',
  ])('keeps %s', (html) => {
    expect(roundTrip(html)).toBe(html);
  });

  it('returns an empty string for an empty document', () => {
    expect(make().getData()).toBe('');
  });

  it('embeds only known video providers', () => {
    const html = roundTrip('<figure class="luno-media" data-url="https://youtu.be/dQw4w9WgXcQ"></figure>');
    expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
    expect(roundTrip('<iframe src="https://evil.example/x"></iframe><p>a</p>')).toBe('<p>a</p>');
  });

  it('publishes column widths as a colgroup', () => {
    const html = roundTrip('<table><tbody><tr><td data-colwidth="120"><p>a</p></td><td><p>b</p></td></tr></tbody></table>');
    expect(html).toContain('<colgroup><col style="width: 120px"><col></colgroup>');
  });
});

describe('security', () => {
  it('drops scripts, handlers and dangerous addresses', () => {
    const spy = vi.fn();
    (window as unknown as { pwned: unknown }).pwned = spy;
    const html = roundTrip(
      '<script>pwned()</script><p onclick="pwned()"><a href="java\tscript:pwned()">a</a> <a href=" JavaScript:pwned()">b</a></p>' +
        '<img src="x" onerror="pwned()"><img src="data:text/html,<script>pwned()</script>">' +
        '<figure class="luno-media" data-url="javascript:pwned()"></figure>',
    );
    expect(html).not.toMatch(/script|onclick|onerror|href|data:text/i);
    expect(spy).not.toHaveBeenCalled();
  });

  it('refuses unsafe values passed to commands', () => {
    make('<p>text</p>');
    select(1, 5);
    expect(editor.execute('link', 'javascript:alert(1)')).toBe(false);
    editor.execute('textColor', 'red; background-image: url(https://evil.example)');
    expect(editor.getData()).toBe('<p>text</p>');
    expect(editor.execute('image', { src: 'vbscript:x' })).toBe(false);
  });
});

describe('commands', () => {
  it('toggles marks and block types', () => {
    make('<p>Hello</p>');
    select(1, 6);
    editor.execute('bold');
    expect(editor.getData()).toBe('<p><strong>Hello</strong></p>');
    expect(editor.isActive('bold')).toBe(true);
    editor.execute('bold');
    editor.execute('heading', 2);
    expect(editor.getData()).toBe('<h2>Hello</h2>');
  });

  it('switches between list types and back to a paragraph', () => {
    make('<h1>item</h1>');
    select(2);
    editor.execute('bulletList');
    expect(editor.getData()).toBe('<ul><li><p>item</p></li></ul>');
    editor.execute('orderedList');
    expect(editor.getData()).toBe('<ol><li><p>item</p></li></ol>');
    editor.execute('orderedList');
    expect(editor.getData()).toBe('<p>item</p>');
  });

  it('inserts a table and edits it', () => {
    make('<p>a</p>');
    select(2);
    editor.execute('table', 2, 2);
    expect(editor.isActive('table')).toBe(true);
    editor.execute('addColumnAfter');
    const html = editor.getData();
    expect(html.match(/<th>/g)).toHaveLength(3);
    expect(html.match(/<td>/g)).toHaveLength(3);
  });

  it('does not destroy an image when a block type is chosen in its caption', () => {
    make('<figure class="luno-image luno-image-center"><img src="https://example.com/a.png" alt=""><figcaption>cap</figcaption></figure>');
    select(2);
    expect(editor.execute('heading', 1)).toBe(false);
    type(' ');
    select(1);
    type('# ');
    expect(editor.getData()).toContain('<figcaption># ');
  });

  it('does nothing while read-only', () => {
    make('<p>Hello</p>', { readOnly: true });
    select(1, 6);
    expect(editor.execute('bold')).toBe(false);
    expect(editor.getData()).toBe('<p>Hello</p>');
    editor.setReadOnly(false);
    expect(editor.execute('bold')).toBe(true);
  });
});

describe('typing shortcuts', () => {
  it.each([
    ['## Title', '<h2>Title</h2>'],
    ['- one', '<ul><li><p>one</p></li></ul>'],
    ['3. one', '<ol start="3"><li><p>one</p></li></ol>'],
    ['> said', '<blockquote><p>said</p></blockquote>'],
    ['a **bold** b', '<p>a <strong>bold</strong> b</p>'],
    ['*it*', '<p><em>it</em></p>'],
    ['`x`', '<p><code>x</code></p>'],
    ['(c) a -> b', '<p>© a → b</p>'],
    ['---', '<hr><p></p>'],
    ['see www.example.com ', '<p>see <a href="https://www.example.com">www.example.com</a> </p>'],
  ])('%s', (input, output) => {
    make();
    type(input);
    expect(editor.getData()).toBe(output);
  });

  it.each([
    ["x ", "**bold**", "<p>x <strong>bold</strong></p>"],
    ["x **bo", "ld**", "<p>x <strong>bold</strong></p>"],
    ["x", " **bold**", "<p>x **bold**</p>"],
    ["", "see www.example.com ", "<p>see www.example.com </p>"],
    ["a ", "->", "<p>a →</p>"],
  ])("loses nothing when %j is followed by %j in one piece", (typed, chunk, output) => {
    make();
    type(typed);
    const { view } = editor;
    const { from, to } = view.state.selection;
    const insert = () => view.state.tr.insertText(chunk, from, to);
    if (!view.someProp("handleTextInput", (handle) => handle(view, from, to, chunk, insert))) view.dispatch(insert());
    expect(editor.getData()).toBe(output);
  });

  it('starts a to-do list with [ ]', () => {
    make();
    type('[ ] task');
    expect(editor.getData()).toContain('class="luno-todo-item" data-checked="false"');
  });
});

describe('Markdown', () => {
  it('round-trips the common constructs', () => {
    const source = [
      '# Title',
      'Some **bold**, *italic*, ~~old~~ and [a link](https://example.com).',
      '- [x] done\n- [ ] todo',
      '```js\nconst a = 1;\n```',
      '| a | b |\n| --- | --- |\n| 1 | 2 |',
    ].join('\n\n');
    make().setMarkdown(source);
    expect(editor.getMarkdown()).toBe(source);
  });

  it('never turns raw HTML into markup', () => {
    expect(markdownToHTML('<img src=x onerror=alert(1)>')).not.toContain('<img');
  });
});

describe('tools', () => {
  it('finds and replaces across blocks', () => {
    make('<p>Cat and cat</p><p>CAT</p>');
    const { view } = editor;
    setSearch('cat')(view.state, view.dispatch);
    expect(getSearch(view.state).matches).toHaveLength(3);
    replaceAll('dog')(view.state, view.dispatch);
    expect(editor.getData()).toBe('<p>dog and dog</p><p>dog</p>');
  });

  it('counts Vietnamese words and characters', () => {
    make('<p>Xin chào thế giới</p><p>hai từ</p>');
    expect(editor.getStats()).toEqual({ words: 6, characters: 23 });
  });

  it('edits HTML source', () => {
    const onChange = vi.fn();
    make('<p>old</p>', { onChange });
    editor.toggleSource();
    const source = editor.element.querySelector('textarea')!;
    expect(source.value).toBe('<p>old</p>');
    source.value = '<h3>new</h3>';
    source.dispatchEvent(new Event('input'));
    expect(onChange).toHaveBeenLastCalledWith('<h3>new</h3>', editor);
    editor.toggleSource();
    expect(editor.getData()).toBe('<h3>new</h3>');
    editor.execute('undo');
    expect(editor.getData()).toBe('<p>old</p>');
  });

  it('autosaves once after typing stops, and flushes on destroy', async () => {
    vi.useFakeTimers();
    const save = vi.fn();
    make('', { autosave: { save, delay: 100 } });
    type('ab');
    await vi.advanceTimersByTimeAsync(100);
    expect(save).toHaveBeenCalledExactlyOnceWith('<p>ab</p>');
    type('c');
    editor.destroy();
    expect(save).toHaveBeenLastCalledWith('<p>abc</p>');
    vi.useRealTimers();
  });

  it('rebuilds lists pasted from Word', () => {
    const item = (level: number, marker: string, text: string) =>
      `<p class="MsoListParagraph" style="mso-list:l0 level${level} lfo1"><span style="mso-list:Ignore">${marker}</span>${text}</p>`;
    const html = cleanPastedHTML(item(1, '1.', 'one') + item(2, '·', 'sub') + item(1, '2.', 'two'));
    expect(roundTrip(html)).toBe('<ol><li><p>one</p><ul><li><p>sub</p></li></ul></li><li><p>two</p></li></ol>');
  });

  it('renders the toolbar and rejects unknown items', () => {
    make('', { language: 'vi' });
    expect(editor.element.querySelector('[data-item="bold"]')?.getAttribute('aria-label')).toBe('Đậm');
    expect(() => make('', { toolbar: ['nope'] })).toThrow('nope');
  });
});

describe('Markdown formatting', () => {
  const rich =
    '<p><u>under</u> H<sub>2</sub>O x<sup>2</sup> <span style="color: #e53935">red</span> ' +
    '<mark style="background-color: #fff59d">hot</mark> <span style="font-size: 24px">big</span></p>';

  it('survives a round trip', () => {
    const source = make(rich);
    const markdown = source.getMarkdown();
    expect(markdown).toContain('<u>under</u> H<sub>2</sub>O');
    const before = source.getData();
    source.setMarkdown(markdown);
    expect(source.getData()).toBe(before);
  });

  it('keeps a font family with quotes', () => {
    make('<p><span style="font-family: &quot;Courier New&quot;, monospace">code</span></p>');
    const before = editor.getData();
    editor.setMarkdown(editor.getMarkdown());
    expect(editor.getData()).toBe(before);
  });

  it('can leave the tags out', () => {
    expect(make(rich).getMarkdown({ html: false })).toBe('under H2O x2 red hot big');
  });

  it('keeps typed tags as text', () => {
    make('<p>write &lt;u&gt;this&lt;/u&gt; literally</p>');
    editor.setMarkdown(editor.getMarkdown());
    expect(editor.getData()).toBe('<p>write &lt;u&gt;this&lt;/u&gt; literally</p>');
  });

  it('accepts nothing but the listed tags', () => {
    for (const attack of [
      '<img src=x onerror=alert(1)>',
      '<u onclick="alert(1)">x</u>',
      '<span style="color: url(javascript:alert(1))">x</span>',
      '<span style="color: red; background: url(//evil)">x</span>',
      '<mark style="background-color: red" onmouseover="alert(1)">x</mark>',
    ]) {
      const html = markdownToHTML(attack);
      const body = new DOMParser().parseFromString(html, 'text/html').body;
      expect(body.querySelector('img, [onclick], [onmouseover], [style*="url"]'), attack).toBeNull();
    }
  });
});

describe('shortcuts over a selection', () => {
  const selectAll = () => editor.execute('selectAll');
  /** The whole text in one input, over the selection. */
  const chunk = (text: string) => {
    const { view } = editor;
    const { from, to } = view.state.selection;
    const insert = () => view.state.tr.insertText(text, from, to);
    if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, text, insert))) view.dispatch(insert());
  };

  it('types plain text when the whole document is selected', () => {
    make('<h1>Title</h1>');
    selectAll();
    expect(() => chunk('---')).not.toThrow();
    expect(editor.getData()).toBe('<p>---</p>');
  });

  it('leaves a selection across blocks to normal typing', () => {
    make('<p>one</p><p>two</p>');
    editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 1, 9)));
    chunk('[ ] ');
    expect(editor.getData()).toBe('<p>[ ] </p>');
  });

  it('replaces the selection with the space that completes a link', () => {
    make('<p>see https://example.com NEXT</p>');
    editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(editor.view.state.doc, 24, 29)));
    chunk(' ');
    expect(editor.getData()).toBe('<p>see <a href="https://example.com">https://example.com</a> </p>');
  });
});

describe('on a textarea', () => {
  function field(value: string, html = '<form><textarea name="body"></textarea></form>') {
    document.body.innerHTML = html;
    const area = document.querySelector('textarea')!;
    area.defaultValue = value;
    return area;
  }

  it('takes the value, stands beside the field and hands it back', () => {
    const area = field('<p>Hello</p>');
    editor = new LunoEditor(area);
    expect(editor.getData()).toBe('<p>Hello</p>');
    expect(area.contains(editor.element)).toBe(false);
    expect(area.nextElementSibling).toBe(editor.element);
    expect(area.style.display).toBe('none');
    editor.destroy();
    expect(area.style.display).toBe('');
    expect(area.value).toBe('<p>Hello</p>');
  });

  it('keeps the value up to date, including silent changes', () => {
    const area = field('<p>a</p>');
    const heard = vi.fn();
    area.addEventListener('input', heard);
    editor = new LunoEditor(area);
    editor.execute('insertText', 'b');
    expect(area.value).toBe(editor.getData());
    editor.setData('<p>c</p>', { silent: true });
    expect(new FormData(area.form!).get('body')).toBe('<p>c</p>');
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('follows a form reset', async () => {
    const area = field('<p>start</p>');
    editor = new LunoEditor(area);
    editor.setData('<p>changed</p>');
    area.form!.reset();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(editor.getData()).toBe('<p>start</p>');
  });

  it('is named by the label, without moving inside it', () => {
    const area = field('', '<label>Message <textarea></textarea></label>');
    editor = new LunoEditor(area);
    expect(editor.view.dom.getAttribute('aria-label')).toBe('Message');
    expect(editor.element.closest('label')).toBeNull();
  });
});

describe('pasting an address', () => {
  function paste(data: string, from: number, to: number, text: string) {
    const e = make(data);
    e.view.dispatch(e.view.state.tr.setSelection(TextSelection.create(e.view.state.doc, from, to)));
    const clipboard = { getData: (type: string) => (type === 'text/plain' ? text : ''), files: [], types: ['text/plain'] };
    const event = Object.assign(new Event('paste', { cancelable: true }), { clipboardData: clipboard });
    e.view.dom.dispatchEvent(event);
    return e.getData();
  }

  it('links the selected text', () => {
    expect(paste('<p>hello world</p>', 1, 6, 'https://example.com')).toBe('<p><a href="https://example.com">hello</a> world</p>');
  });

  it('leaves other pastes alone', () => {
    expect(paste('<p>hello world</p>', 1, 6, 'two words')).toBe('<p>two words world</p>');
  });

  it('does not link inside code', () => {
    expect(paste('<pre><code>hello</code></pre>', 1, 6, 'https://example.com')).not.toContain('<a');
  });
});
