import { lift, setBlockType, toggleMark, wrapIn, selectAll } from 'prosemirror-commands';
import { redo, undo } from 'prosemirror-history';
import type { Attrs, MarkType, Node, NodeType, ResolvedPos, Schema } from 'prosemirror-model';
import { liftListItem, sinkListItem, wrapInList } from 'prosemirror-schema-list';
import { type Command, type EditorState, NodeSelection, Selection, type TextSelection } from 'prosemirror-state';
import {
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow,
  deleteTable,
  mergeCells,
  setCellAttr,
  splitCell,
  toggleHeaderColumn,
  toggleHeaderRow,
} from 'prosemirror-tables';
import { MAX_INDENT } from './schema';
import { parseMediaUrl, safeCss, sanitizeImageSrc, sanitizeUrl } from './url';

export interface ImageAttrs {
  src?: string;
  alt?: string;
  width?: string | null;
  align?: 'left' | 'center' | 'right';
  href?: string | null;
}

export function findAncestor(state: EditorState, test: (node: Node) => boolean) {
  const { $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const node = $from.node(depth);
    if (test(node)) return { node, pos: $from.before(depth), depth };
  }
  return null;
}

export const nearestList = (state: EditorState) =>
  findAncestor(state, (node) => !!node.type.spec.group?.includes('list'));

/** The image that is selected, or whose caption holds the cursor. */
export function activeImage(state: EditorState): { node: Node; pos: number } | null {
  const { selection } = state;
  if (selection instanceof NodeSelection) {
    return selection.node.type.name === 'image' ? { node: selection.node, pos: selection.from } : null;
  }
  const { $from } = selection;
  return $from.parent.type.name === 'image' ? { node: $from.parent, pos: $from.before() } : null;
}

/** The stretch of text around a position that shares one mark of the given type. */
export function markRange($pos: ResolvedPos, type: MarkType) {
  const parent = $pos.parent;
  let found = parent.childAfter($pos.parentOffset);
  if (!found.node || !type.isInSet(found.node.marks)) found = parent.childBefore($pos.parentOffset);
  const mark = found.node && type.isInSet(found.node.marks);
  if (!found.node || !mark) return null;

  let start = found.index;
  let end = start + 1;
  let from = $pos.start() + found.offset;
  let to = from + found.node.nodeSize;
  while (start > 0 && mark.isInSet(parent.child(start - 1).marks)) from -= parent.child(--start).nodeSize;
  while (end < parent.childCount && mark.isInSet(parent.child(end).marks)) to += parent.child(end++).nodeSize;
  return { from, to, mark };
}

/** Adds, replaces or (with null) removes a mark that carries a value. */
function setMark(name: string, attrs: Attrs | null): Command {
  return (state, dispatch) => {
    const type = state.schema.marks[name]!;
    const { empty, ranges } = state.selection;
    if (dispatch) {
      const tr = state.tr;
      if (empty) {
        if (attrs) tr.addStoredMark(type.create(attrs));
        else tr.removeStoredMark(type);
      } else {
        for (const { $from, $to } of ranges) {
          tr.removeMark($from.pos, $to.pos, type);
          if (attrs) tr.addMark($from.pos, $to.pos, type.create(attrs));
        }
      }
      dispatch(tr);
    }
    return true;
  };
}

const cssMarkCommand = (name: string, attr: string) => (value?: string | null) => {
  const safe = safeCss(value);
  return setMark(name, safe ? { [attr]: safe } : null);
};

const toggle = (name: string): Command => (state, dispatch, view) =>
  toggleMark(state.schema.marks[name]!)(state, dispatch, view);

const removeFormat: Command = (state, dispatch) => {
  const { from, to, empty } = state.selection;
  if (dispatch) {
    const tr = state.tr.setStoredMarks([]);
    if (!empty) {
      for (const type of Object.values(state.schema.marks)) {
        if (type.name !== 'link') tr.removeMark(from, to, type);
      }
    }
    dispatch(tr);
  }
  return true;
};

/** Changes the type of the selected text blocks. Image captions are text blocks too and are skipped. */
function setTextBlock(typeName: string, attrs: Attrs = {}): Command {
  return (state, dispatch) => {
    const type = state.schema.nodes[typeName]!;
    const { from, to } = state.selection;
    const targets: { pos: number; node: Node }[] = [];
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.isTextblock && node.type.name !== 'image') targets.push({ node, pos });
    });
    if (!targets.length) return false;
    if (dispatch) {
      const tr = state.tr;
      for (const { node, pos } of targets) {
        const start = tr.mapping.map(pos + 1);
        const keep: Attrs =
          'align' in (type.spec.attrs ?? {})
            ? { align: node.attrs.align ?? null, indent: node.attrs.indent ?? 0 }
            : {};
        tr.setBlockType(start, start + node.content.size, type, { ...keep, ...attrs });
      }
      dispatch(tr.scrollIntoView());
    }
    return true;
  };
}

function toggleList(listName: 'bullet_list' | 'ordered_list' | 'todo_list'): Command {
  return (state, dispatch) => {
    const listType = state.schema.nodes[listName]!;
    const itemType = state.schema.nodes[listName === 'todo_list' ? 'todo_item' : 'list_item']!;
    const list = nearestList(state);

    if (list) {
      if (list.node.type === listType) {
        return liftListItem(list.node.firstChild!.type)(state, dispatch);
      }
      if (dispatch) {
        const items: Node[] = [];
        list.node.forEach((item) => items.push(itemType.create(null, item.content)));
        const tr = state.tr.replaceWith(list.pos, list.pos + list.node.nodeSize, listType.create(null, items));
        // Only node types changed, so every position is still valid.
        tr.setSelection(state.selection.getBookmark().resolve(tr.doc));
        dispatch(tr.scrollIntoView());
      }
      return true;
    }

    if (state.selection.$from.parent.type.name !== 'heading') return wrapInList(listType)(state, dispatch);

    // List items must start with a paragraph.
    const { from, to } = state.selection;
    const tr = state.tr.setBlockType(from, to, state.schema.nodes.paragraph!);
    return wrapInList(listType)(state.apply(tr), (wrapped) => {
      wrapped.steps.forEach((step) => tr.step(step));
      dispatch?.(tr.scrollIntoView());
    });
  };
}

const toggleBlockquote: Command = (state, dispatch, view) =>
  findAncestor(state, (n) => n.type.name === 'blockquote')
    ? lift(state, dispatch, view)
    : wrapIn(state.schema.nodes.blockquote!)(state, dispatch, view);

const toggleCodeBlock = (language = ''): Command => (state, dispatch, view) =>
  state.selection.$from.parent.type.name === 'code_block'
    ? setBlockType(state.schema.nodes.paragraph!)(state, dispatch, view)
    : setTextBlock('code_block', { language })(state, dispatch, view);

function setAlign(align: string | null): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    let changed = false;
    const image = activeImage(state);
    if (image) {
      const value = align === 'left' || align === 'right' ? align : 'center';
      tr.setNodeMarkup(image.pos, undefined, { ...image.node.attrs, align: value });
      changed = true;
    } else {
      const { from, to } = state.selection;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (!node.isTextblock || node.type.name === 'image' || !('align' in node.attrs)) return;
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, align });
        changed = true;
      });
    }
    if (changed && dispatch) {
      tr.setSelection(state.selection.getBookmark().resolve(tr.doc));
      dispatch(tr);
    }
    return changed;
  };
}

function shiftIndent(delta: 1 | -1): Command {
  return (state, dispatch) => {
    const list = nearestList(state);
    if (list) {
      const item = list.node.firstChild!.type;
      return (delta > 0 ? sinkListItem(item) : liftListItem(item))(state, dispatch);
    }
    const tr = state.tr;
    let changed = false;
    const { from, to } = state.selection;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (!node.isTextblock || !('indent' in node.attrs)) return;
      const indent = Math.max(0, Math.min(MAX_INDENT, node.attrs.indent + delta));
      if (indent === node.attrs.indent) return;
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent });
      changed = true;
    });
    if (changed) dispatch?.(tr);
    return changed;
  };
}

const link = (href: string, target: '_blank' | null = null): Command => (state, dispatch) => {
  const url = sanitizeUrl(href);
  if (!url) return false;
  const type = state.schema.marks.link!;
  const mark = type.create({ href: url, target });
  const { from, to, empty, $from } = state.selection;
  if (dispatch) {
    const tr = state.tr;
    const existing = empty ? markRange($from, type) : null;
    if (existing) tr.removeMark(existing.from, existing.to, type).addMark(existing.from, existing.to, mark);
    else if (empty) tr.replaceSelectionWith(state.schema.text(url, [mark]), false);
    else tr.removeMark(from, to, type).addMark(from, to, mark);
    dispatch(tr.scrollIntoView());
  }
  return true;
};

const unlink: Command = (state, dispatch) => {
  const type = state.schema.marks.link!;
  const { from, to, empty, $from } = state.selection;
  const range = empty ? markRange($from, type) : { from, to };
  if (!range) return false;
  dispatch?.(state.tr.removeMark(range.from, range.to, type));
  return true;
};

/** Inserts a block, keeping an empty paragraph after it when it would be last. */
function insertBlock(create: (schema: Schema) => Node | null): Command {
  return (state, dispatch) => {
    const node = create(state.schema);
    if (!node) return false;
    if (!dispatch) return true;
    const { $from } = state.selection;
    const tr = state.tr;
    if ($from.parent.type.name === 'image') tr.insert($from.after(), node);
    else tr.replaceSelectionWith(node);

    let at = -1;
    tr.doc.descendants((child, pos) => {
      if (child === node) at = pos;
      return at < 0;
    });
    if (at >= 0) {
      const after = at + node.nodeSize;
      if (after === tr.doc.content.size) tr.insert(after, state.schema.nodes.paragraph!.create());
      const inside = node.type.name === 'table' ? at + 1 : after;
      tr.setSelection(Selection.near(tr.doc.resolve(inside), 1));
    }
    dispatch(tr.scrollIntoView());
    return true;
  };
}

function insertInline(typeName: string, attrs: Attrs): Command {
  return (state, dispatch) => {
    const type: NodeType = state.schema.nodes[typeName]!;
    const { $from } = state.selection;
    if (!$from.parent.canReplaceWith($from.index(), $from.index(), type)) return false;
    dispatch?.(state.tr.replaceSelectionWith(type.create(attrs), false).scrollIntoView());
    return true;
  };
}

const image = (attrs: ImageAttrs): Command =>
  insertBlock((schema) => {
    const src = sanitizeImageSrc(attrs.src);
    if (!src) return null;
    return schema.nodes.image!.create({
      src,
      alt: attrs.alt ?? '',
      width: safeCss(attrs.width),
      align: attrs.align ?? 'center',
      href: sanitizeUrl(attrs.href),
    });
  });

const updateImage = (attrs: ImageAttrs): Command => (state, dispatch) => {
  const current = activeImage(state);
  if (!current) return false;
  if (dispatch) {
    const next = { ...current.node.attrs, ...attrs };
    next.width = safeCss(next.width);
    next.href = sanitizeUrl(next.href);
    next.src = sanitizeImageSrc(next.src) ?? current.node.attrs.src;
    const tr = state.tr.setNodeMarkup(current.pos, undefined, next);
    tr.setSelection(NodeSelection.create(tr.doc, current.pos));
    dispatch(tr);
  }
  return true;
};

const table = (rows = 3, cols = 3, header = true): Command =>
  insertBlock((schema) => {
    const { table, table_row, table_cell, table_header } = schema.nodes;
    const row = (cell: NodeType) =>
      table_row!.create(null, Array.from({ length: Math.max(1, cols) }, () => cell.createAndFill()!));
    return table!.create(
      null,
      Array.from({ length: Math.max(1, rows) }, (_, i) => row(header && i === 0 ? table_header! : table_cell!)),
    );
  });

/**
 * Every editing command, by name. Each entry takes its arguments and returns a
 * ProseMirror command, so plugins can add their own the same way.
 */
export const commands = {
  undo: () => undo,
  redo: () => redo,
  selectAll: () => selectAll,

  bold: () => toggle('strong'),
  italic: () => toggle('em'),
  underline: () => toggle('underline'),
  strike: () => toggle('strike'),
  code: () => toggle('code'),
  subscript: () => toggle('subscript'),
  superscript: () => toggle('superscript'),
  textColor: cssMarkCommand('text_color', 'color'),
  highlight: cssMarkCommand('highlight', 'color'),
  fontSize: cssMarkCommand('font_size', 'size'),
  fontFamily: cssMarkCommand('font_family', 'family'),
  removeFormat: () => removeFormat,

  paragraph: () => setTextBlock('paragraph'),
  heading: (level: number) => setTextBlock('heading', { level }),
  codeBlock: toggleCodeBlock,
  blockquote: () => toggleBlockquote,
  align: (value: string | null) => setAlign(value),
  indent: () => shiftIndent(1),
  outdent: () => shiftIndent(-1),

  bulletList: () => toggleList('bullet_list'),
  orderedList: () => toggleList('ordered_list'),
  todoList: () => toggleList('todo_list'),

  link,
  unlink: () => unlink,

  image,
  updateImage,
  media: (url: string) =>
    insertBlock((schema) => (parseMediaUrl(url) ? schema.nodes.media!.create({ url }) : null)),
  horizontalRule: () => insertBlock((schema) => schema.nodes.horizontal_rule!.create()),
  pageBreak: () => insertBlock((schema) => schema.nodes.page_break!.create()),
  bookmark: (id: string) => {
    const clean = id.trim().replace(/\s+/g, '-');
    return clean ? insertInline('bookmark', { id: clean }) : () => false;
  },
  mention: (id: string, label: string) => insertInline('mention', { id, label }),
  insertText: (text: string): Command => (state, dispatch) => {
    dispatch?.(state.tr.insertText(text).scrollIntoView());
    return true;
  },

  table,
  addRowBefore: () => addRowBefore,
  addRowAfter: () => addRowAfter,
  deleteRow: () => deleteRow,
  addColumnBefore: () => addColumnBefore,
  addColumnAfter: () => addColumnAfter,
  deleteColumn: () => deleteColumn,
  mergeCells: () => mergeCells,
  splitCell: () => splitCell,
  toggleHeaderRow: () => toggleHeaderRow,
  toggleHeaderColumn: () => toggleHeaderColumn,
  cellBackground: (color: string | null) => setCellAttr('background', safeCss(color)),
  deleteTable: () => deleteTable,
};

export type Commands = typeof commands;
export type CommandName = keyof Commands;

const MARK_NAMES: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  underline: 'underline',
  strike: 'strike',
  code: 'code',
  subscript: 'subscript',
  superscript: 'superscript',
  link: 'link',
  textColor: 'text_color',
  highlight: 'highlight',
  fontSize: 'font_size',
  fontFamily: 'font_family',
};

/** The mark of a type at the cursor, or the first one inside the selection. */
export function currentMark(state: EditorState, type: MarkType) {
  const { empty, $from, from, to } = state.selection as TextSelection;
  if (empty) return type.isInSet(state.storedMarks ?? $from.marks()) ?? null;
  let found = null as ReturnType<MarkType['isInSet']> | null;
  state.doc.nodesBetween(from, to, (node) => {
    found ??= type.isInSet(node.marks) ?? null;
    return !found;
  });
  return found;
}

export function isActive(state: EditorState, name: string, value?: unknown): boolean {
  const markName = MARK_NAMES[name];
  if (markName) {
    const mark = currentMark(state, state.schema.marks[markName]!);
    return !!mark && (value === undefined || Object.values(mark.attrs)[0] === value);
  }
  const block = state.selection.$from.parent;
  switch (name) {
    case 'paragraph':
      return block.type.name === 'paragraph';
    case 'heading':
      return block.type.name === 'heading' && (value === undefined || block.attrs.level === value);
    case 'codeBlock':
      return block.type.name === 'code_block';
    case 'blockquote':
      return !!findAncestor(state, (n) => n.type.name === 'blockquote');
    case 'bulletList':
      return nearestList(state)?.node.type.name === 'bullet_list';
    case 'orderedList':
      return nearestList(state)?.node.type.name === 'ordered_list';
    case 'todoList':
      return nearestList(state)?.node.type.name === 'todo_list';
    case 'table':
      return !!findAncestor(state, (n) => n.type.name === 'table');
    case 'image':
      return !!activeImage(state);
    case 'align':
      return (activeImage(state)?.node.attrs.align ?? block.attrs.align ?? 'left') === value;
    default:
      return false;
  }
}
