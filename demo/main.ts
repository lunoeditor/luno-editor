/// <reference types="vite/client" />
import { themes, type ThemeName } from 'luno-editor-theme';
import 'luno-editor-theme/all.css';
import { LunoEditor, type LunoOptions } from '../src';
import '../src/styles/luno.css';
import './demo.css';
import { people, sample } from './sample';

const find = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;

const host = find('#editor-host');
const typeSelect = find<HTMLSelectElement>('#type');
const languageSelect = find<HTMLSelectElement>('#language');
const readOnly = find<HTMLInputElement>('#read-only');
const code = find('#code');

let theme: ThemeName = 'aurora';
let output: 'html' | 'markdown' = 'html';
let editor: LunoEditor | undefined;

function show() {
  if (!editor) return;
  find('#words').textContent = `${editor.getStats().words} words`;
  code.textContent = output === 'html' ? editor.getData() : editor.getMarkdown();
}

/** Layout and language are creation options, so changing them builds the editor again. */
function create(data: string) {
  editor?.destroy();
  editor = new LunoEditor(host, {
    data,
    theme,
    type: typeSelect.value as LunoOptions['type'],
    language: languageSelect.value as 'en' | 'vi',
    statusBar: true,
    placeholder: 'Write something…',
    mention: {
      feed: (query) => people.filter((p) => p.label.toLocaleLowerCase().startsWith(query.toLocaleLowerCase())),
    },
  });
  editor.setReadOnly(readOnly.checked);
  editor.on('change', show);
  show();
}

function selectTheme(name: ThemeName) {
  theme = name;
  editor?.setTheme(name);
  find('.page').classList.toggle('dark', themes.find((t) => t.name === name)!.dark);
  for (const button of document.querySelectorAll('.themes button')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-theme') === name));
  }
}

for (const item of themes) {
  const button = document.createElement('button');
  button.type = 'button';
  button.title = item.description;
  button.setAttribute('data-theme', item.name);
  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.background = `conic-gradient(${item.swatch[0]} 0 33%, ${item.swatch[1]} 0 66%, ${item.swatch[2]} 0)`;
  button.append(dot, item.label);
  button.addEventListener('click', () => selectTheme(item.name));
  find('.themes').append(button);
}

for (const select of [typeSelect, languageSelect]) {
  select.addEventListener('change', () => create(editor!.getData()));
}
readOnly.addEventListener('change', () => editor?.setReadOnly(readOnly.checked));
for (const tab of document.querySelectorAll<HTMLButtonElement>('[data-output]')) {
  tab.addEventListener('click', () => {
    output = tab.dataset.output as typeof output;
    document.querySelectorAll('[data-output]').forEach((t) => t.setAttribute('aria-pressed', String(t === tab)));
    show();
  });
}

create(sample);
selectTheme(theme);
