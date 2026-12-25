import { InputRule, inputRules, textblockTypeInputRule, wrappingInputRule } from 'prosemirror-inputrules';
import type { Schema } from 'prosemirror-model';
import { EditorState, type Plugin, type Transaction } from 'prosemirror-state';
import { commands } from './commands';

const inCaption = (state: EditorState) => state.selection.$from.parent.type.name === 'image';

interface RuleInternals {
  match: RegExp;
  handler: (state: EditorState, match: RegExpMatchArray, start: number, end: number) => Transaction | null;
}

/** Block shortcuts must not replace an image whose caption is being typed. */
function outsideCaptions(rule: InputRule): InputRule {
  const { match, handler } = rule as unknown as RuleInternals;
  return new InputRule(
    match,
    (state, found, start, end) => (inCaption(state) ? null : handler(state, found, start, end)),
    rule as unknown as { inCode?: boolean; inCodeMark?: boolean; undoable?: boolean },
  );
}

/**
 * Shortcuts apply to typing inside one block. Over a selection that spans blocks, or the
 * whole document, the text is simply typed.
 */
function withinOneBlock(rule: InputRule): InputRule {
  const { match, handler } = rule as unknown as RuleInternals;
  const options = rule as unknown as { inCode?: boolean; inCodeMark?: boolean; undoable?: boolean };
  return new InputRule(
    match,
    (state, found, start, end) => {
      const { $from, $to } = state.selection;
      return $from.parent.isTextblock && $from.sameParent($to) ? handler(state, found, start, end) : null;
    },
    options,
  );
}

/** Turns **text** and friends into marks as the closing character is typed. */
function markRule(regexp: RegExp, markName: string): InputRule {
  return new InputRule(
    regexp,
    (state, match, start, end) => {
      const [full, wrapped, inner] = match as unknown as [string, string, string];
      const from = start + full.indexOf(wrapped);
      // An IME or autocorrect can deliver several characters at once, none of them in the document yet.
      const typedAt = state.selection.from;
      if (from > typedAt) return null;
      const marker = (wrapped.length - inner.length) / 2;
      const innerEnd = from + marker + inner.length;
      const tr =
        innerEnd <= typedAt
          ? state.tr.delete(innerEnd, end).delete(from, from + marker)
          : state.tr.replaceWith(from, end, state.schema.text(inner, state.doc.resolve(from).marks()));
      const type = state.schema.marks[markName]!;
      return tr.addMark(from, from + inner.length, type.create()).removeStoredMark(type);
    },
    { inCodeMark: false },
  );
}

const textRule = (regexp: RegExp, output: string) => new InputRule(regexp, output, { inCodeMark: false });

export function buildInputRules(schema: Schema): Plugin {
  const { heading, blockquote, bullet_list, ordered_list, code_block, horizontal_rule, paragraph } = schema.nodes;

  const blocks = [
    textblockTypeInputRule(/^(#{1,6})\s$/, heading!, (m) => ({ level: m[1]!.length })),
    textblockTypeInputRule(/^```([\w+#-]*)\s$/, code_block!, (m) => ({ language: m[1] })),
    wrappingInputRule(/^\s*>\s$/, blockquote!),
    wrappingInputRule(/^\s*[-+*]\s$/, bullet_list!),
    wrappingInputRule(
      /^(\d+)\.\s$/,
      ordered_list!,
      (m) => ({ order: Number(m[1]) }),
      (m, node) => node.childCount + node.attrs.order === Number(m[1]),
    ),
    new InputRule(/^\s*\[\s?\]\s$/, (state, _match, start, end) => {
      const tr = state.tr.delete(start, end);
      // A state without plugins, so that nothing appends steps of its own.
      const scratch = EditorState.create({ doc: tr.doc, selection: tr.selection });
      commands.todoList()(scratch, (converted) => converted.steps.forEach((step) => tr.step(step)));
      return tr;
    }),
    // The dash rule below turns "--" into "—" first.
    new InputRule(/^(?:---|—-)$/, (state, _match, start, end) => {
      const tr = state.tr.delete(start, end);
      const $start = tr.doc.resolve(start);
      return tr.replaceWith($start.before(), $start.after(), [horizontal_rule!.create(), paragraph!.create()]);
    }),
  ];

  const autolink = new InputRule(
    /(?:^|\s)((?:https?:\/\/|www\.)[^\s<>]*[^\s<>.,;:!?)\]}'"])[.,;:!?)\]}'"]*\s$/,
    (state, match, start, end) => {
      // Only the closing space may be new; a whole address arriving at once is left as typed.
      if (end - start < match[0].length - 1) return null;
      const url = match[1]!;
      const from = start + match[0].indexOf(url);
      const href = url.startsWith('www.') ? `https://${url}` : url;
      if (from + url.length > state.selection.from) return null;
      return state.tr.insertText(' ', state.selection.from, end).addMark(from, from + url.length, state.schema.marks.link!.create({ href }));
    },
  );

  return inputRules({
    rules: [
      ...blocks.map(outsideCaptions),
      markRule(/(?:^|\s)(\*\*([^*\s](?:[^*]*[^*\s])?)\*\*)$/, 'strong'),
      markRule(/(?:^|\s)(\*([^*\s](?:[^*]*[^*\s])?)\*)$/, 'em'),
      markRule(/(?:^|\s)(~~([^~]+)~~)$/, 'strike'),
      markRule(/(?:^|\s)(`([^`]+)`)$/, 'code'),
      autolink,
      textRule(/\(c\)$/i, '©'),
      textRule(/\(r\)$/i, '®'),
      textRule(/\(tm\)$/i, '™'),
      textRule(/->$/, '→'),
      textRule(/<-$/, '←'),
      textRule(/!=$/, '≠'),
      textRule(/\.\.\.$/, '…'),
      textRule(/--$/, '—'),
    ].map(withinOneBlock),
  });
}
