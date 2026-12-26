/// <reference types="vite/client" />
import { themes, type ThemeName } from 'luno-editor-theme';
import { LunoEditor, type LunoOptions } from '../src';
import { find, findAll, isDark, onModeChange, pageTheme } from './site/common';
import { highlight } from './site/highlight';
import { startSky } from './site/hero';
import { people, sample } from './sample';

const host = find('#editor-host');
const typeSelect = find<HTMLSelectElement>('#type');
const toolbarSelect = find<HTMLSelectElement>('#toolbar');
const languageSelect = find<HTMLSelectElement>('#language');
const themeSelect = find<HTMLSelectElement>('#theme');
const readOnly = find<HTMLSelectElement>('#read-only');
const output = find('#output');

const BASIC = ['undo', 'redo', '|', 'heading', 'bold', 'italic', 'link', '|', 'bulletList', 'orderedList', 'table'];

let theme: ThemeName = pageTheme();
/** Until a theme is picked, the editor follows the page's light or dark mode. */
let picked = false;
let format: 'code' | 'html' | 'markdown' | 'text' = 'code';
let editor: LunoEditor | undefined;

function configCode() {
  const options = [
    `  theme: '${theme}',`,
    typeSelect.value !== 'classic' && `  type: '${typeSelect.value}',`,
    toolbarSelect.value === 'basic' && `  toolbar: [${BASIC.map((i) => `'${i}'`).join(', ')}],`,
    toolbarSelect.value === 'none' && '  toolbar: false,',
    languageSelect.value !== 'en' && `  language: '${languageSelect.value}',`,
    readOnly.value && '  readOnly: true,',
  ].filter(Boolean);
  return `import { LunoEditor } from 'luno-editor';
import 'luno-editor/style.css';
import 'luno-editor-theme/${theme}.css';

new LunoEditor('#editor', {
${options.join('\n')}
});`;
}

function show() {
  if (!editor) return;
  find('#words').textContent = `${editor.getStats().words} words`;
  if (format === 'code') output.innerHTML = highlight(configCode(), 'ts');
  else if (format === 'html') output.textContent = editor.getData();
  else output.textContent = format === 'markdown' ? editor.getMarkdown() : editor.getText();
}

/** Layout, toolbar and language are creation options, so changing them builds the editor again. */
function create(data: string) {
  editor?.destroy();
  editor = new LunoEditor(host, {
    data,
    theme,
    type: typeSelect.value as LunoOptions['type'],
    toolbar: toolbarSelect.value === 'full' ? undefined : toolbarSelect.value === 'basic' ? BASIC : false,
    language: languageSelect.value as 'en' | 'vi',
    statusBar: true,
    placeholder: 'Write something…',
    mention: {
      feed: (query) => people.filter((p) => p.label.toLocaleLowerCase().startsWith(query.toLocaleLowerCase())),
    },
  });
  editor.setReadOnly(!!readOnly.value);
  editor.on('change', show);
  show();
}

function selectTheme(name: ThemeName) {
  theme = name;
  editor?.setTheme(name);
  stage.setTheme(name);
  themeSelect.value = name;
  const about = themes.find((item) => item.name === name)!;
  find('#theme-about').textContent = `${about.label}: ${about.description}.`;
  for (const button of findAll('[data-theme]')) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === name));
  }
  show();
}

const conic = ([a, b, c]: readonly string[]) => `conic-gradient(${a} 0 33%, ${b} 0 66%, ${c} 0)`;

function themeButton(name: ThemeName) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.theme = name;
  button.addEventListener('click', () => {
    picked = true;
    selectTheme(name);
  });
  return button;
}

for (const item of themes) {
  themeSelect.add(new Option(item.label, item.name));

  const spine = themeButton(item.name);
  // Each spine wears its theme's own colors and type.
  spine.setAttribute('aria-label', item.label);
  spine.innerHTML = `<span class="luno" data-luno-theme="${item.name}">${item.label}</span>`;
  find('.shelf').appendChild(document.createElement('li')).append(spine);
}

themeSelect.addEventListener('change', () => {
  picked = true;
  selectTheme(themeSelect.value as ThemeName);
});

/** A second editor, above the shelf, to see the chosen theme on. */
const stage = new LunoEditor(find('#theme-stage'), {
  theme,
  toolbar: ['heading', '|', 'bold', 'italic', 'link', '|', 'bulletList', 'todoList', 'table'],
  statusBar: true,
  data: '<h2>Notes from the night shift</h2><p>The <strong>quick brown fox</strong> writes <em>after dark</em>, with <a href="https://example.com">a link</a> and <code>inline code</code>.</p><blockquote><p>Every theme is a set of CSS variables.</p></blockquote><ul class="luno-todo-list"><li class="luno-todo-item" data-checked="true"><div><p>Pick a theme</p></div></li><li class="luno-todo-item"><div><p>Make it yours</p></div></li></ul>',
});

for (const select of [typeSelect, toolbarSelect, languageSelect]) {
  select.addEventListener('change', () => create(editor!.getData()));
}
readOnly.addEventListener('change', () => {
  editor?.setReadOnly(!!readOnly.value);
  show();
});
find('#reset').addEventListener('click', () => create(sample));

/** Marks one button of a group as pressed. */
function pressed(buttons: HTMLElement[], active: HTMLElement) {
  for (const button of buttons) button.setAttribute('aria-pressed', String(button === active));
}

for (const tab of findAll('[data-output]')) {
  tab.addEventListener('click', () => {
    format = tab.dataset.output as typeof format;
    pressed(findAll('[data-output]'), tab);
    show();
  });
}

for (const manager of findAll('[data-install]')) {
  manager.addEventListener('click', () => {
    pressed(findAll('[data-install]'), manager);
    find('#install').textContent = `${manager.dataset.install} luno-editor`;
  });
}

for (const code of findAll('.dialects pre code')) {
  code.innerHTML = highlight(code.textContent!, code.dataset.language!);
}

onModeChange(() => {
  if (!picked) selectTheme(isDark() ? 'midnight' : 'aurora');
});

create(sample);
selectTheme(theme);
startSky(find('.hero'), find<HTMLCanvasElement>('.sky'), find<HTMLButtonElement>('.motion'), find('.moon'));
