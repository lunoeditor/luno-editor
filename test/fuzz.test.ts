/// <reference types="vite/client" />
import { NodeSelection, TextSelection } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';
import { LunoEditor } from '../src';
import { commands } from '../src/commands';

/** Raise it to hunt for bugs: `FUZZ_RUNS=5000 npm test`. */
const env = import.meta.env as Record<string, string | undefined>;
const RUNS = Number(env.FUZZ_RUNS ?? 80);
/** Long hunts run in batches: memory grows in jsdom. */
const FROM = Number(env.FUZZ_FROM ?? 1);

const START = [
  '<h1>Title</h1><p>Some <strong>bold</strong> and <a href="https://example.com">a link</a>.</p>',
  '<ul><li><p>one</p><ul><li><p>two</p></li></ul></li></ul><blockquote><p>quote</p></blockquote>',
  '<ul class="luno-todo-list"><li class="luno-todo-item" data-checked="true"><div><p>done</p></div></li></ul>',
  '<figure class="luno-image"><img src="https://example.com/a.png" alt=""><figcaption>cap</figcaption></figure>',
  '<table><tbody><tr><th><p>a</p></th><th><p>b</p></th></tr><tr><td><p>1</p></td><td><p></p></td></tr></tbody></table>',
  '<pre data-language="js"><code>x = 1</code></pre><hr><p></p>',
].join('');

const TYPED = [
  '**bold**', '*it*', '__b__', '_i_', '~~x~~', '`c`', 'https://example.com ', 'www.example.com ', '- ', '* ', '1. ',
  '[ ] ', '[x] ', '> ', '# ', '## ', '``` ', '---', '___ ', '...', '->', '<-', '(c)', '(r)', '(tm)', '--', ' ', 'a', '/', '@',
];

const ARGS: Record<string, unknown[]> = {
  heading: [2],
  align: ['center'],
  link: ['https://example.com'],
  image: [{ src: 'https://example.com/a.png' }],
  updateImage: [{ width: '50%' }],
  media: ['https://youtu.be/dQw4w9WgXcQ'],
  bookmark: ['mark'],
  mention: ['1', 'Maya'],
  insertText: ['text'],
  table: [2, 2],
  cellBackground: ['#ff0000'],
  textColor: ['#ff0000'],
  highlight: ['#ff0000'],
  fontSize: ['18px'],
  fontFamily: ['serif'],
};

const NAMES = Object.keys(commands).filter((name) => name !== 'undo' && name !== 'redo');

function random(seed: number) {
  let state = seed;
  return (below: number) => ((state = (state * 48271) % 2147483647) % below);
}

/** Goes through the input rules, the way typing does. */
function type(editor: LunoEditor, text: string) {
  const { view } = editor;
  const { from, to } = view.state.selection;
  const insert = () => view.state.tr.insertText(text, from, to);
  if (!view.someProp('handleTextInput', (handle) => handle(view, from, to, text, insert))) view.dispatch(insert());
}

describe('random editing', () => {
  it(`stays valid, and undo and redo are exact (${RUNS} runs)`, async () => {
    const failures: string[] = [];
    for (let seed = FROM; seed < FROM + RUNS && failures.length < 5; seed++) {
      const pick = random(seed);
      const editor = new LunoEditor(document.createElement('div'), { data: START });
      const { view } = editor;
      const before = editor.getData();
      const log: string[] = [];
      try {
        for (let step = 0; step < 16; step++) {
          const size = view.state.doc.content.size;
          const a = pick(size);
          const b = pick(2) ? a : pick(size);
          const node = view.state.doc.nodeAt(a);
          const selection =
            pick(10) === 0 && node && !node.isText && NodeSelection.isSelectable(node)
              ? NodeSelection.create(view.state.doc, a)
              : TextSelection.between(view.state.doc.resolve(a), view.state.doc.resolve(b));
          view.dispatch(view.state.tr.setSelection(selection));

          const kind = pick(3);
          if (kind === 0) {
            const name = NAMES[pick(NAMES.length)]!;
            log.push(`${name}@${selection.from}-${selection.to}`);
            editor.execute(name, ...(ARGS[name] ?? []));
          } else {
            // One chunk, as autocorrect and IMEs send it, or one key at a time.
            const text = TYPED[pick(TYPED.length)]! + (pick(3) ? '' : TYPED[pick(TYPED.length)]!);
            log.push(`${kind === 1 ? 'chunk' : 'keys'} ${JSON.stringify(text)}@${selection.from}-${selection.to}`);
            if (kind === 1) type(editor, text);
            else for (const key of text) type(editor, key);
          }
          view.state.doc.check();
        }
        const after = editor.getData();
        for (let i = 0; i < 200 && editor.execute('undo'); i++);
        if (editor.getData() !== before) failures.push(`seed ${seed}: undo differs after ${log.join(', ')}`);
        for (let i = 0; i < 200 && editor.execute('redo'); i++);
        if (editor.getData() !== after) failures.push(`seed ${seed}: redo differs after ${log.join(', ')}`);

        // Both formats must load again without throwing.
        editor.setData(after);
        editor.setMarkdown(editor.getMarkdown());
        editor.view.state.doc.check();
      } catch (error) {
        failures.push(`seed ${seed}: ${error} after ${log.join(', ')}`);
      }
      editor.destroy();
      // Lets jsdom release the destroyed editor; long runs run out of memory without it.
      await new Promise((done) => setTimeout(done));
    }
    expect(failures).toEqual([]);
  }, 600_000);
});
