import type { Node } from 'prosemirror-model';
import { type Command, type EditorState, Plugin, PluginKey, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';

export interface Match {
  from: number;
  to: number;
}

export interface SearchState {
  query: string;
  caseSensitive: boolean;
  matches: Match[];
  index: number;
}

export const searchKey = new PluginKey<SearchState>('luno-search');

function findMatches(doc: Node, query: string, caseSensitive: boolean): Match[] {
  const matches: Match[] = [];
  if (!query) return matches;
  const pattern = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), caseSensitive ? 'gu' : 'giu');
  doc.descendants((block, pos) => {
    if (!block.isTextblock) return true;
    // Inline atoms take one position, so they become one placeholder character.
    let text = '';
    block.forEach((child) => (text += child.isText ? child.text : '\ufffc'));
    for (const match of text.matchAll(pattern)) {
      const from = pos + 1 + match.index;
      matches.push({ from, to: from + match[0].length });
    }
    return false;
  });
  return matches;
}

export function searchPlugin(): Plugin<SearchState> {
  return new Plugin<SearchState>({
    key: searchKey,
    state: {
      init: () => ({ query: '', caseSensitive: false, matches: [], index: 0 }),
      apply(tr, previous, _oldState, state) {
        const meta = tr.getMeta(searchKey) as Partial<SearchState> | undefined;
        if (!meta && (!tr.docChanged || !previous.query)) return previous;
        const next = { ...previous, ...meta };
        next.matches = findMatches(state.doc, next.query, next.caseSensitive);
        if (meta?.query !== undefined && meta.index === undefined) {
          const after = next.matches.findIndex((m) => m.from >= state.selection.from);
          next.index = Math.max(0, after);
        }
        next.index = next.matches.length ? (next.index + next.matches.length) % next.matches.length : 0;
        return next;
      },
    },
    props: {
      decorations(state) {
        const search = searchKey.getState(state)!;
        return DecorationSet.create(
          state.doc,
          search.matches.map((m, i) =>
            Decoration.inline(m.from, m.to, {
              class: i === search.index ? 'luno-match luno-match-current' : 'luno-match',
            }),
          ),
        );
      },
    },
  });
}

export const getSearch = (state: EditorState): SearchState => searchKey.getState(state)!;

export const setSearch = (query: string, caseSensitive = false): Command => (state, dispatch) => {
  dispatch?.(state.tr.setMeta(searchKey, { query, caseSensitive }));
  return true;
};

export const findStep = (step: 1 | -1): Command => (state, dispatch) => {
  const { matches, index } = getSearch(state);
  if (!matches.length) return false;
  const next = (index + step + matches.length) % matches.length;
  const { from, to } = matches[next]!;
  dispatch?.(
    state.tr
      .setMeta(searchKey, { index: next })
      .setSelection(TextSelection.create(state.doc, from, to))
      .scrollIntoView(),
  );
  return true;
};

export const replaceCurrent = (replacement: string): Command => (state, dispatch) => {
  const { matches, index } = getSearch(state);
  const match = matches[index];
  if (!match) return false;
  dispatch?.(state.tr.insertText(replacement, match.from, match.to).setMeta(searchKey, { index }).scrollIntoView());
  return true;
};

export const replaceAll = (replacement: string): Command => (state, dispatch) => {
  const { matches } = getSearch(state);
  if (!matches.length) return false;
  if (dispatch) {
    const tr = state.tr;
    // Back to front, so earlier positions stay valid.
    for (let i = matches.length - 1; i >= 0; i--) tr.insertText(replacement, matches[i]!.from, matches[i]!.to);
    dispatch(tr);
  }
  return true;
};
