import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { h, placeAt } from '../ui/dom';

export interface SuggestionItem {
  label: string;
  /** Called after the typed trigger and query have been removed. */
  run(view: EditorView): void;
}

export interface SuggestionOptions {
  trigger: string;
  /** Accessible name of the menu. */
  label: string;
  /** Only open when the trigger is the first thing in the block. */
  startOfBlock?: boolean;
  items(query: string): SuggestionItem[] | Promise<SuggestionItem[]>;
  /** Element the menu is positioned inside. */
  host: HTMLElement;
}

/** A keyboard-driven menu opened by typing a character such as "/" or "@". */
export function suggestionPlugin({ trigger, label, startOfBlock, items, host }: SuggestionOptions): Plugin {
  const escaped = trigger.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  const pattern = new RegExp(`${startOfBlock ? '^' : '(?:^|\\s)'}${escaped}([^\\s${escaped}]{0,30})$`, 'u');
  const menu = h('div', { class: 'luno-popover luno-suggestions', role: 'listbox', 'aria-label': label });
  let list: SuggestionItem[] = [];
  let selected = 0;
  let range: { from: number; to: number; query: string } | null = null;
  let dismissedAt = -1;
  let request = 0;

  const close = () => {
    request++;
    list = [];
    range = null;
    menu.remove();
  };

  const choose = (view: EditorView, item: SuggestionItem) => {
    if (!range) return;
    view.dispatch(view.state.tr.delete(range.from, range.to));
    close();
    item.run(view);
    view.focus();
  };

  const render = (view: EditorView) => {
    menu.replaceChildren(
      ...list.map((item, i) => {
        const option = h(
          'button',
          { type: 'button', class: 'luno-option', role: 'option', 'aria-selected': String(i === selected) },
          item.label,
        );
        option.addEventListener('mousedown', (event) => {
          event.preventDefault();
          choose(view, item);
        });
        return option;
      }),
    );
    menu.children[selected]?.scrollIntoView?.({ block: 'nearest' });
  };

  const detect = (view: EditorView) => {
    const { $from, empty } = view.state.selection;
    if (!empty || !view.editable || $from.parent.type.spec.code) return null;
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
    const match = pattern.exec(before);
    if (!match) return null;
    const query = match[1]!;
    return { from: $from.pos - query.length - trigger.length, to: $from.pos, query };
  };

  const update = async (view: EditorView) => {
    const next = detect(view);
    if (!next) {
      dismissedAt = -1;
      return close();
    }
    if (next.from === dismissedAt || (range && range.from === next.from && range.query === next.query)) return;
    range = next;
    const ticket = ++request;
    const found = await items(next.query);
    if (ticket !== request || view.isDestroyed) return;
    list = found;
    selected = 0;
    if (!list.length) return menu.remove();
    render(view);
    host.appendChild(menu);
    try {
      const at = view.coordsAtPos(next.from);
      placeAt(menu, host, at.left, at.bottom + 4);
    } catch {
      // No layout available (for example in a test environment).
    }
  };

  return new Plugin({
    view: (view) => {
      const onBlur = () => close();
      view.dom.addEventListener('blur', onBlur);
      return {
        update: (next, previous) => {
          if (!next.state.doc.eq(previous.doc) || !next.state.selection.eq(previous.selection)) void update(next);
        },
        destroy: () => {
          view.dom.removeEventListener('blur', onBlur);
          close();
        },
      };
    },
    props: {
      handleKeyDown(view, event) {
        if (!menu.isConnected || !list.length) return false;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          selected = (selected + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length;
          render(view);
          return true;
        }
        if (event.key === 'Enter' || event.key === 'Tab') {
          choose(view, list[selected]!);
          return true;
        }
        if (event.key === 'Escape') {
          dismissedAt = range?.from ?? -1;
          close();
          return true;
        }
        return false;
      },
    },
  });
}
