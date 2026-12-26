/// <reference types="vite/client" />
import { themes, type ThemeName } from 'luno-editor-theme';
import { LunoEditor, type LunoOptions } from '../src';
import guide from './content/guide.md?raw';
import { find, findAll, isDark, onModeChange, pageTheme } from './site/common';
import { codeBlock, highlight } from './site/highlight';
import { people, sample } from './sample';

const host = find('#editor-host');
const typeSelect = find<HTMLSelectElement>('#type');
const toolbarSelect = find<HTMLSelectElement>('#toolbar');
const languageSelect = find<HTMLSelectElement>('#language');
const readOnly = find<HTMLInputElement>('#read-only');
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
    readOnly.checked && '  readOnly: true,',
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
  editor.setReadOnly(readOnly.checked);
  editor.on('change', show);
  show();
}

function selectTheme(name: ThemeName) {
  theme = name;
  editor?.setTheme(name);
  for (const button of findAll('[data-theme]')) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === name));
  }
  show();
}

const conic = ([a, b, c]: readonly string[]) => `conic-gradient(${a} 0 33%, ${b} 0 66%, ${c} 0)`;

for (const item of themes) {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.title = item.description;
  chip.dataset.theme = item.name;
  chip.innerHTML = `<span class="dot"></span>${item.label}`;
  chip.querySelector<HTMLElement>('.dot')!.style.background = conic(item.swatch);
  chip.addEventListener('click', () => {
    picked = true;
    selectTheme(item.name);
  });
  find('.themes').append(chip);

  // The gallery shows each theme's real editor styles, without a live editor each.
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'card';
  card.innerHTML = `<span class="preview luno" data-luno-theme="${item.name}" aria-hidden="true"><span class="luno-toolbar"><b>B</b><i>I</i><u>U</u></span><span class="luno-content"><strong>Aa</strong><span>The quick brown fox</span></span></span><span class="name">${item.label}</span><span class="about">${item.description}</span>`;
  card.addEventListener('click', () => {
    picked = true;
    selectTheme(item.name);
    find('#playground').scrollIntoView();
  });
  find('.gallery').append(card);
}

for (const select of [typeSelect, toolbarSelect, languageSelect]) {
  select.addEventListener('change', () => create(editor!.getData()));
}
readOnly.addEventListener('change', () => {
  editor?.setReadOnly(readOnly.checked);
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

// The framework examples are the ones in the docs, so there is one copy to keep right.
const sections: Record<string, string> = { javascript: 'Quick start', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid' };
function showFramework(tab: HTMLElement) {
  pressed(findAll('[data-framework]'), tab);
  const section = guide.replace(/\r\n/g, '\n').split(/^## /m).find((part) => part.startsWith(`${sections[tab.dataset.framework!]}\n`))!;
  const blocks = [...section.matchAll(/```(\w+)\n([\s\S]*?)```/g)];
  find('#framework-code').innerHTML = blocks.map((block) => codeBlock(block[2]!, block[1]!)).join('');
}
for (const tab of findAll('[data-framework]')) tab.addEventListener('click', () => showFramework(tab));
showFramework(find('[data-framework]'));

onModeChange(() => {
  if (!picked) selectTheme(isDark() ? 'midnight' : 'aurora');
});

create(sample);
selectTheme(theme);
