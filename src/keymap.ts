import { baseKeymap, chainCommands, exitCode } from 'prosemirror-commands';
import { undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Schema } from 'prosemirror-model';
import { splitListItem } from 'prosemirror-schema-list';
import { type Command, type Plugin, TextSelection } from 'prosemirror-state';
import { addRowAfter, goToNextCell, isInTable } from 'prosemirror-tables';
import { commands } from './commands';

export interface KeymapActions {
  openLink(): void;
  openFind(): void;
  focusToolbar(): void;
}

/** Enter in an image caption leaves the image instead of splitting it in two. */
const exitCaption: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if ($from.parent.type.name !== 'image') return false;
  if (dispatch) {
    const after = $from.after();
    const tr = state.tr.insert(after, state.schema.nodes.paragraph!.create());
    dispatch(tr.setSelection(TextSelection.create(tr.doc, after + 1)).scrollIntoView());
  }
  return true;
};

/** Tab past the last cell adds a row. */
const tabInTable: Command = (state, dispatch) => {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  addRowAfter(state, (tr) => {
    goToNextCell(1)(state.apply(tr), (move) => tr.setSelection(TextSelection.create(tr.doc, move.selection.from)));
    dispatch?.(tr);
  });
  return true;
};

export function buildKeymaps(schema: Schema, actions: KeymapActions): Plugin[] {
  const act = (run: () => void): Command => () => {
    run();
    return true;
  };
  const hardBreak: Command = (state, dispatch) => {
    dispatch?.(state.tr.replaceSelectionWith(schema.nodes.hard_break!.create()).scrollIntoView());
    return true;
  };

  const keys: Record<string, Command> = {
    'Mod-z': commands.undo(),
    'Shift-Mod-z': commands.redo(),
    'Mod-y': commands.redo(),
    Backspace: undoInputRule,
    'Mod-b': commands.bold(),
    'Mod-i': commands.italic(),
    'Mod-u': commands.underline(),
    'Mod-Shift-x': commands.strike(),
    'Mod-e': commands.code(),
    'Mod-Alt-0': commands.paragraph(),
    'Mod-Shift-7': commands.orderedList(),
    'Mod-Shift-8': commands.bulletList(),
    'Mod-Shift-9': commands.todoList(),
    'Mod-Shift-l': commands.align('left'),
    'Mod-Shift-e': commands.align('center'),
    'Mod-Shift-r': commands.align('right'),
    'Mod-Shift-j': commands.align('justify'),
    'Mod-]': commands.indent(),
    'Mod-[': commands.outdent(),
    'Shift-Enter': chainCommands(exitCode, hardBreak),
    'Mod-Enter': chainCommands(exitCode, hardBreak),
    Enter: chainCommands(
      exitCaption,
      splitListItem(schema.nodes.list_item!),
      splitListItem(schema.nodes.todo_item!, { checked: false }),
    ),
    Tab: chainCommands(tabInTable, commands.indent()),
    'Shift-Tab': chainCommands(goToNextCell(-1), commands.outdent()),
    'Mod-k': act(actions.openLink),
    'Mod-f': act(actions.openFind),
    'Alt-F10': act(actions.focusToolbar),
  };
  for (let level = 1; level <= 6; level++) keys[`Mod-Alt-${level}`] = commands.heading(level);

  return [keymap(keys), keymap(baseKeymap)];
}
