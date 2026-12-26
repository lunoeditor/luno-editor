import { button, DEFAULT_TOOLBAR, LunoEditor, type LunoOptions, type LunoPlugin } from '../src';
import { findAll, onModeChange, pageTheme, showLinkedSection } from './site/common';
import { people } from './sample';

const insertDate: LunoPlugin = {
  name: 'insert-date',
  commands: {
    insertDate: () => (state, dispatch) => {
      dispatch?.(state.tr.insertText(new Date().toLocaleDateString()));
      return true;
    },
  },
  toolbarItems: {
    insertDate: (editor) => button(editor, { label: 'Date', run: () => editor.execute('insertDate') }),
  },
};

const examples: Record<string, LunoOptions> = {
  inline: { type: 'inline', data: '<p>This toolbar appears while you type here.</p>' },
  balloon: { type: 'balloon', data: '<p>Select a few of these words to format them.</p>' },
  toolbar: {
    toolbar: ['undo', 'redo', '|', 'heading', 'bold', 'italic', 'link', '|', 'bulletList', 'table'],
    data: '<p>A shorter toolbar.</p>',
  },
  mention: {
    toolbar: false,
    placeholder: 'Type / for blocks or @ for people…',
    mention: { feed: (query) => people.filter((p) => p.label.toLowerCase().startsWith(query.toLowerCase())) },
  },
  plugin: { plugins: [insertDate], toolbar: [...DEFAULT_TOOLBAR, 'insertDate'], data: '<p>Today is </p>' },
};

const editors = findAll('[data-example]').map(
  (host) => new LunoEditor(host, { ...examples[host.dataset.example!], theme: pageTheme() }),
);
onModeChange(() => editors.forEach((editor) => editor.setTheme(pageTheme())));
showLinkedSection();
