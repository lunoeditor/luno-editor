import type { Command } from 'prosemirror-state';
import type { LunoEditor } from '../editor';
import { findStep, getSearch, replaceAll, replaceCurrent, setSearch } from '../plugins/search';
import { h } from './dom';

export class FindPanel {
  readonly element: HTMLElement;
  private query: HTMLInputElement;
  private replacement: HTMLInputElement;
  private matchCase = h('input', { type: 'checkbox' });
  private count = h('span', { class: 'luno-count', 'aria-live': 'polite' });
  private replaceButtons: HTMLButtonElement[];

  constructor(private editor: LunoEditor) {
    const t = editor.t;
    this.query = h('input', { type: 'text', placeholder: t('findPlaceholder'), 'aria-label': t('findPlaceholder') });
    this.replacement = h('input', { type: 'text', placeholder: t('replaceWith'), 'aria-label': t('replaceWith') });
    const run = (command: Command) => command(editor.view.state, editor.view.dispatch);
    const button = (label: string, click: () => void, text = label) => {
      const element = h('button', { type: 'button', class: 'luno-button', title: label, 'aria-label': label }, text);
      element.addEventListener('click', click);
      return element;
    };

    this.replaceButtons = [
      button(t('replace'), () => editor.isEditable && run(replaceCurrent(this.replacement.value))),
      button(t('replaceAll'), () => editor.isEditable && run(replaceAll(this.replacement.value))),
    ];
    this.element = h(
      'div',
      { class: 'luno-find', role: 'search', hidden: true },
      this.query,
      this.count,
      button(t('previous'), () => run(findStep(-1)), '↑'),
      button(t('next'), () => run(findStep(1)), '↓'),
      this.replacement,
      ...this.replaceButtons,
      h('label', { class: 'luno-check' }, this.matchCase, t('matchCase')),
      button(t('close'), () => this.close(), '✕'),
    );

    const search = () => run(setSearch(this.query.value, this.matchCase.checked));
    this.query.addEventListener('input', search);
    this.matchCase.addEventListener('change', search);
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.close();
      } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
        // Enter in a field would otherwise submit a form around the editor.
        event.preventDefault();
        if (event.target === this.query) run(findStep(event.shiftKey ? -1 : 1));
      }
    });
  }

  open() {
    const { state } = this.editor.view;
    const selected = state.doc.textBetween(state.selection.from, state.selection.to, '\n');
    if (selected && !selected.includes('\n')) this.query.value = selected;
    this.element.hidden = false;
    setSearch(this.query.value, this.matchCase.checked)(this.editor.view.state, this.editor.view.dispatch);
    this.query.focus();
    this.query.select();
  }

  close() {
    this.element.hidden = true;
    setSearch('')(this.editor.view.state, this.editor.view.dispatch);
    this.editor.focus();
  }

  update() {
    const { matches, index } = getSearch(this.editor.view.state);
    this.count.textContent = `${matches.length ? index + 1 : 0}/${matches.length}`;
    for (const button of this.replaceButtons) button.disabled = !this.editor.isEditable || !matches.length;
  }
}
