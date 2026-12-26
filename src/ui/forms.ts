// Contents of the popovers. Each builder returns an element and reports back through `editor`.
import { currentMark, activeImage } from '../commands';
import type { LunoEditor } from '../editor';
import { h } from './dom';

const COLORS = [
  '#000000', '#434343', '#666666', '#999999', '#cccccc', '#ffffff',
  '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa',
  '#ffcdd2', '#ffe0b2', '#fff9c4', '#c8e6c9', '#bbdefb', '#e1bee7',
];

const SPECIAL_CHARS = '© ® ™ § ¶ † ‡ • · … – — « » “ ” ‘ ’ ° ± × ÷ ≈ ≠ ≤ ≥ ∞ √ ∑ π µ Ω ← → ↑ ↓ ↔ ⇒ ⇔ € £ ¥ ₫ ¢ ½ ¼ ¾ ² ³ ✓ ✗ ★ ☆'.split(' ');
const EMOJI = '😀 😄 😁 😂 🤣 😊 😍 😘 😎 🤔 😅 😭 😡 😴 🥳 🤩 👍 👎 👏 🙏 💪 👀 ❤️ 💔 🔥 ✨ 🎉 🎯 ✅ ❌ ⚠️ ❓ 💡 📌 📎 📅 📝 📈 🚀 ☕ 🌟 🌈'.split(' ');

function commandButton(label: string, attrs: Record<string, string>, run: () => void) {
  const button = h('button', { type: 'button', ...attrs }, label);
  button.addEventListener('mousedown', (event) => event.preventDefault());
  button.addEventListener('click', run);
  return button;
}

/** A small form; `submit` returns false to keep the popover open and show an error. */
function form(editor: LunoEditor, submitLabel: string, fields: HTMLElement[], submit: () => boolean) {
  const error = h('p', { class: 'luno-error', role: 'alert' });
  const element = h(
    'form',
    { class: 'luno-form', novalidate: true },
    ...fields,
    error,
    h('button', { type: 'submit', class: 'luno-primary' }, submitLabel),
  );
  element.addEventListener('submit', (event) => {
    event.preventDefault();
    // The editor may sit inside the page's own form, which must not hear this.
    event.stopPropagation();
    if (submit()) {
      editor.popover.close();
      editor.focus();
    } else error.textContent = editor.t('invalidUrl');
  });
  return element;
}

function field(label: string, attrs: Record<string, string>) {
  const input = h('input', { type: 'text', ...attrs });
  return { input, element: h('label', { class: 'luno-field' }, h('span', {}, label), input) };
}

export function colorPanel(editor: LunoEditor, apply: (color: string | null) => void) {
  const pick = (color: string | null) => {
    apply(color);
    editor.popover.close();
    editor.focus();
  };
  const swatches = COLORS.map((color) => {
    const swatch = commandButton('', { class: 'luno-swatch', title: color, 'aria-label': color }, () => pick(color));
    swatch.style.backgroundColor = color;
    return swatch;
  });
  const custom = h('input', { type: 'color', 'aria-label': editor.t('customColor') });
  custom.addEventListener('change', () => pick(custom.value));
  return h(
    'div',
    { class: 'luno-colors' },
    h('div', { class: 'luno-swatches' }, ...swatches),
    h(
      'div',
      { class: 'luno-row' },
      custom,
      commandButton(editor.t('removeColor'), { class: 'luno-option' }, () => pick(null)),
    ),
  );
}

export function tablePanel(editor: LunoEditor) {
  const size = 8;
  const label = h('div', { class: 'luno-grid-label' }, `${editor.t('table')}`);
  const cells: HTMLButtonElement[] = [];
  const preview = (rows: number, cols: number) => {
    label.textContent = `${rows} × ${cols}`;
    cells.forEach((cell, i) => cell.classList.toggle('luno-on', Math.floor(i / size) < rows && i % size < cols));
  };
  for (let i = 0; i < size * size; i++) {
    const rows = Math.floor(i / size) + 1;
    const cols = (i % size) + 1;
    const cell = commandButton('', { class: 'luno-cell', 'aria-label': `${rows} × ${cols}` }, () => {
      editor.popover.close();
      editor.execute('table', rows, cols);
      editor.focus();
    });
    cell.addEventListener('mouseenter', () => preview(rows, cols));
    cell.addEventListener('focus', () => preview(rows, cols));
    cells.push(cell);
  }
  return h('div', {}, h('div', { class: 'luno-table-grid' }, ...cells), label);
}

export function symbolPanel(editor: LunoEditor, kind: 'specialChars' | 'emoji') {
  const symbols = kind === 'emoji' ? EMOJI : SPECIAL_CHARS;
  return h(
    'div',
    { class: 'luno-symbols' },
    ...symbols.map((symbol) =>
      commandButton(symbol, { class: 'luno-symbol' }, () => {
        editor.execute('insertText', symbol);
        editor.popover.close();
        editor.focus();
      }),
    ),
  );
}

export function linkPanel(editor: LunoEditor) {
  const { state } = editor.view;
  const image = activeImage(state);
  const current = image ? null : currentMark(state, state.schema.marks.link!);
  const url = field(editor.t('url'), { placeholder: 'https://', inputmode: 'url' });
  url.input.value = (image ? image.node.attrs.href : current?.attrs.href) ?? '';
  const newTab = h('input', { type: 'checkbox' });
  newTab.checked = current?.attrs.target === '_blank';

  const element = form(
    editor,
    editor.t('apply'),
    [url.element, ...(image ? [] : [h('label', { class: 'luno-check' }, newTab, editor.t('openInNewTab'))])],
    () => {
      const value = url.input.value.trim();
      if (image) return editor.execute('updateImage', { href: value || null });
      return value ? editor.execute('link', value, newTab.checked ? '_blank' : null) : editor.execute('unlink') || true;
    },
  );
  return element;
}

export function imagePanel(editor: LunoEditor) {
  const url = field(editor.t('url'), { placeholder: 'https://', inputmode: 'url' });
  const alt = field(editor.t('altText'), {});
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    editor.popover.close();
    if (chosen) void editor.insertImageFile(chosen);
  });
  const upload = commandButton(editor.t('uploadImage'), { class: 'luno-option' }, () => file.click());
  return h(
    'div',
    { class: 'luno-stack' },
    upload,
    file,
    form(editor, editor.t('insert'), [url.element, alt.element], () =>
      editor.execute('image', { src: url.input.value, alt: alt.input.value }),
    ),
  );
}

export function altPanel(editor: LunoEditor) {
  const alt = field(editor.t('altText'), {});
  alt.input.value = activeImage(editor.view.state)?.node.attrs.alt ?? '';
  return form(editor, editor.t('apply'), [alt.element], () => editor.execute('updateImage', { alt: alt.input.value }));
}

export function mediaPanel(editor: LunoEditor) {
  const url = field(editor.t('mediaHint'), { placeholder: 'https://youtu.be/…', inputmode: 'url' });
  return form(editor, editor.t('insert'), [url.element], () => editor.execute('media', url.input.value));
}

export function bookmarkPanel(editor: LunoEditor) {
  const name = field(editor.t('bookmarkName'), {});
  return form(editor, editor.t('insert'), [name.element], () => editor.execute('bookmark', name.input.value));
}
