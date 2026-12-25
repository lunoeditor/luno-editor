import { currentMark } from '../commands';
import type { LunoEditor } from '../editor';
import type { MessageKey } from '../i18n';
import { h } from './dom';
import { bookmarkPanel, colorPanel, imagePanel, linkPanel, mediaPanel, symbolPanel, tablePanel } from './forms';
import { icons, type IconName } from './icons';

export interface ToolbarControl {
  element: HTMLElement;
  update(): void;
}

export type ToolbarItem = (editor: LunoEditor) => ToolbarControl;

export interface ButtonSpec {
  label: string;
  icon?: IconName;
  run(anchor: HTMLButtonElement): void;
  active?(): boolean;
  enabled?(): boolean;
  /** Stays usable while the editor is read-only or showing HTML source. */
  always?: boolean;
}

export function button(editor: LunoEditor, spec: ButtonSpec): ToolbarControl {
  const element = h('button', {
    type: 'button',
    class: 'luno-button',
    title: spec.label,
    'aria-label': spec.label,
  });
  if (spec.icon) element.innerHTML = icons[spec.icon];
  else element.textContent = spec.label;
  element.addEventListener('mousedown', (event) => event.preventDefault());
  element.addEventListener('click', () => spec.run(element));
  return {
    element,
    update() {
      element.disabled = (!spec.always && !editor.isEditable) || spec.enabled?.() === false;
      if (spec.active) element.setAttribute('aria-pressed', String(spec.active()));
    },
  };
}

interface SelectSpec {
  label: string;
  options: [value: string, text: string][];
  value(): string;
  change(value: string): void;
}

function select(editor: LunoEditor, spec: SelectSpec): ToolbarControl {
  const element = h(
    'select',
    { class: 'luno-select', title: spec.label, 'aria-label': spec.label },
    ...spec.options.map(([value, text]) => h('option', { value }, text)),
  );
  element.addEventListener('change', () => {
    spec.change(element.value);
    editor.focus();
  });
  return {
    element,
    update() {
      element.disabled = !editor.isEditable;
      element.value = spec.value();
    },
  };
}

const command = (name: string, icon: IconName, label: MessageKey, ...args: unknown[]): ToolbarItem => (editor) =>
  button(editor, {
    label: editor.t(label),
    icon,
    run: () => {
      editor.execute(name, ...args);
      editor.focus();
    },
    active: () => editor.isActive(name),
  });

/** Like `command`, but greyed out when it cannot run. */
const action = (name: string, icon: IconName, label: MessageKey): ToolbarItem => (editor) =>
  button(editor, {
    label: editor.t(label),
    icon,
    run: () => {
      editor.execute(name);
      editor.focus();
    },
    enabled: () => editor.can(name),
  });

const panel = (
  icon: IconName,
  label: MessageKey,
  content: (editor: LunoEditor) => HTMLElement,
  activeName?: string,
): ToolbarItem => (editor) =>
  button(editor, {
    label: editor.t(label),
    icon,
    run: (anchor) => editor.popover.toggle(anchor, () => content(editor)),
    active: activeName ? () => editor.isActive(activeName) : undefined,
  });

const align = (value: string, icon: IconName, label: MessageKey): ToolbarItem => (editor) =>
  button(editor, {
    label: editor.t(label),
    icon,
    run: () => {
      editor.execute('align', value);
      editor.focus();
    },
    active: () => editor.isActive('align', value),
  });

const FONTS: [string, string][] = [
  ['Arial, Helvetica, sans-serif', 'Arial'],
  ['Cambria, "Times New Roman", serif', 'Cambria'],
  ['"Times New Roman", Times, serif', 'Times New Roman'],
  ['Verdana, Geneva, sans-serif', 'Verdana'],
  ['"Courier New", Courier, monospace', 'Courier New'],
];
const SIZES = ['12px', '14px', '18px', '24px', '32px', '48px'];

const markValue = (editor: LunoEditor, name: string, attr: string): string => {
  const { state } = editor.view;
  return currentMark(state, state.schema.marks[name]!)?.attrs[attr] ?? '';
};

export const toolbarItems: Record<string, ToolbarItem> = {
  undo: action('undo', 'undo', 'undo'),
  redo: action('redo', 'redo', 'redo'),

  heading: (editor) =>
    select(editor, {
      label: editor.t('style'),
      options: [
        ['0', editor.t('paragraph')],
        ...[1, 2, 3, 4].map((n): [string, string] => [String(n), `${editor.t('heading')} ${n}`]),
      ],
      value: () => {
        const block = editor.view.state.selection.$from.parent;
        return block.type.name === 'heading' ? String(block.attrs.level) : '0';
      },
      change: (value) =>
        value === '0' ? editor.execute('paragraph') : editor.execute('heading', Number(value)),
    }),
  fontFamily: (editor) =>
    select(editor, {
      label: editor.t('fontFamily'),
      options: [['', editor.t('fontFamily')], ...FONTS],
      value: () => markValue(editor, 'font_family', 'family'),
      change: (value) => editor.execute('fontFamily', value || null),
    }),
  fontSize: (editor) =>
    select(editor, {
      label: editor.t('fontSize'),
      options: [['', editor.t('fontSize')], ...SIZES.map((s): [string, string] => [s, s])],
      value: () => markValue(editor, 'font_size', 'size'),
      change: (value) => editor.execute('fontSize', value || null),
    }),

  bold: command('bold', 'bold', 'bold'),
  italic: command('italic', 'italic', 'italic'),
  underline: command('underline', 'underline', 'underline'),
  strike: command('strike', 'strike', 'strike'),
  code: command('code', 'code', 'code'),
  subscript: command('subscript', 'subscript', 'subscript'),
  superscript: command('superscript', 'superscript', 'superscript'),
  textColor: panel('textColor', 'textColor', (editor) => colorPanel(editor, (c) => editor.execute('textColor', c))),
  highlight: panel('highlight', 'highlight', (editor) => colorPanel(editor, (c) => editor.execute('highlight', c))),
  removeFormat: command('removeFormat', 'removeFormat', 'removeFormat'),

  alignLeft: align('left', 'alignLeft', 'alignLeft'),
  alignCenter: align('center', 'alignCenter', 'alignCenter'),
  alignRight: align('right', 'alignRight', 'alignRight'),
  alignJustify: align('justify', 'alignJustify', 'alignJustify'),

  bulletList: command('bulletList', 'bulletList', 'bulletList'),
  orderedList: command('orderedList', 'orderedList', 'orderedList'),
  todoList: command('todoList', 'todoList', 'todoList'),
  outdent: action('outdent', 'outdent', 'outdent'),
  indent: action('indent', 'indent', 'indent'),

  link: panel('link', 'link', linkPanel, 'link'),
  image: panel('image', 'image', imagePanel),
  media: panel('media', 'media', mediaPanel),
  table: panel('table', 'table', tablePanel),
  blockquote: command('blockquote', 'blockquote', 'blockquote'),
  codeBlock: command('codeBlock', 'codeBlock', 'codeBlock'),
  horizontalRule: command('horizontalRule', 'horizontalRule', 'horizontalRule'),
  pageBreak: command('pageBreak', 'pageBreak', 'pageBreak'),
  bookmark: panel('bookmark', 'bookmark', bookmarkPanel),
  specialChars: panel('specialChars', 'specialChars', (editor) => symbolPanel(editor, 'specialChars')),
  emoji: panel('emoji', 'emoji', (editor) => symbolPanel(editor, 'emoji')),

  find: (editor) =>
    button(editor, { label: editor.t('find'), icon: 'find', always: true, run: () => editor.openFind() }),
  source: (editor) =>
    button(editor, {
      label: editor.t('source'),
      icon: 'source',
      always: true,
      run: () => editor.toggleSource(),
      active: () => editor.isSourceMode,
    }),
  showBlocks: (editor) =>
    button(editor, {
      label: editor.t('showBlocks'),
      icon: 'showBlocks',
      always: true,
      run: () => editor.toggleShowBlocks(),
      active: () => editor.element.classList.contains('luno-show-blocks'),
    }),
  fullscreen: (editor) =>
    button(editor, {
      label: editor.t('fullscreen'),
      icon: 'fullscreen',
      always: true,
      run: () => editor.toggleFullscreen(),
      active: () => editor.element.classList.contains('luno-fullscreen'),
    }),
};

export const DEFAULT_TOOLBAR = [
  'undo', 'redo', '|',
  'heading', 'fontFamily', 'fontSize', '|',
  'bold', 'italic', 'underline', 'strike', 'code', 'subscript', 'superscript', 'textColor', 'highlight', 'removeFormat', '|',
  'alignLeft', 'alignCenter', 'alignRight', 'alignJustify', '|',
  'bulletList', 'orderedList', 'todoList', 'outdent', 'indent', '|',
  'link', 'image', 'media', 'table', 'blockquote', 'codeBlock', 'horizontalRule', 'pageBreak', 'bookmark', 'specialChars', 'emoji', '|',
  'find', 'source', 'showBlocks', 'fullscreen',
];
