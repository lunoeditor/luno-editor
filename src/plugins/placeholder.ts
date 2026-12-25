import { Plugin } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { isEmptyDoc } from '../serialize';

export function placeholderPlugin(text: () => string): Plugin {
  return new Plugin({
    props: {
      decorations({ doc }) {
        if (!text() || !isEmptyDoc(doc)) return null;
        return DecorationSet.create(doc, [
          Decoration.node(0, doc.firstChild!.nodeSize, { class: 'luno-placeholder', 'data-placeholder': text() }),
        ]);
      },
    },
  });
}
