import MarkdownIt from 'markdown-it';
import { defaultMarkdownSerializer, MarkdownSerializer, type MarkdownSerializerState } from 'prosemirror-markdown';
import type { Node } from 'prosemirror-model';

const markdownIt = new MarkdownIt('default', { html: false, linkify: true });

/** Markdown is turned into HTML first, so it passes through the same parser and sanitizers as HTML. */
export function markdownToHTML(source: string): string {
  const doc = new window.DOMParser().parseFromString(markdownIt.render(source), 'text/html');

  doc.querySelectorAll('pre > code').forEach((code) => {
    code.textContent = (code.textContent ?? '').replace(/\n$/, '');
  });

  // An image alone in a paragraph is a block image.
  doc.querySelectorAll('p').forEach((p) => {
    const only = p.childNodes.length === 1 ? p.firstElementChild : null;
    const linkedImage = only?.tagName === 'A' && only.childNodes.length === 1 && only.firstElementChild?.tagName === 'IMG';
    if (only && (only.tagName === 'IMG' || linkedImage)) p.replaceWith(only);
  });

  doc.querySelectorAll('ul').forEach((ul) => {
    const tasks = Array.from(ul.children).map((li) => {
      const text = (li.querySelector(':scope > p') ?? li).firstChild;
      const match = text?.nodeType === 3 ? /^\[( |x|X)\](\s+|$)/.exec(text.textContent ?? '') : null;
      return match ? { li, text: text!, match } : null;
    });
    if (!tasks.length || tasks.some((t) => !t)) return;
    ul.className = 'luno-todo-list';
    for (const task of tasks) {
      task!.li.className = 'luno-todo-item';
      task!.li.setAttribute('data-checked', String(task!.match[1] !== ' '));
      task!.text.textContent = (task!.text.textContent ?? '').slice(task!.match[0].length);
    }
  });

  return doc.body.innerHTML;
}

const base = defaultMarkdownSerializer;
const plain = { open: '', close: '' };

function writeTable(state: MarkdownSerializerState, table: Node) {
  const rows: string[][] = [];
  table.forEach((row) => {
    const cells: string[] = [];
    row.forEach((cell) => {
      cells.push(serializer.serialize(cell).replace(/\n+/g, ' ').replace(/\|/g, '\\|'));
      for (let i = 1; i < cell.attrs.colspan; i++) cells.push('');
    });
    rows.push(cells);
  });
  const width = Math.max(...rows.map((r) => r.length));
  const line = (cells: string[]) => `| ${Array.from({ length: width }, (_, i) => cells[i] ?? '').join(' | ')} |`;
  const [head = [], ...body] = rows;
  const lines = [line(head), line(Array<string>(width).fill('---')), ...body.map(line)];
  lines.forEach((text, i) => {
    state.write(text);
    if (i < lines.length - 1) state.ensureNewLine();
  });
  state.closeBlock(table);
}

const serializer: MarkdownSerializer = new MarkdownSerializer(
  {
    paragraph: base.nodes.paragraph!,
    heading: base.nodes.heading!,
    blockquote: base.nodes.blockquote!,
    text: base.nodes.text!,
    hard_break: base.nodes.hard_break!,
    code_block(state, node) {
      const runs = node.textContent.match(/`{3,}/g);
      const fence = runs ? `${runs.sort().at(-1)}\`` : '```';
      state.write(`${fence}${node.attrs.language}\n`);
      state.text(node.textContent, false);
      state.ensureNewLine();
      state.write(fence);
      state.closeBlock(node);
    },
    horizontal_rule(state, node) {
      state.write('---');
      state.closeBlock(node);
    },
    page_break(state, node) {
      state.write('---');
      state.closeBlock(node);
    },
    bullet_list(state, node) {
      state.renderList(node, '  ', () => '- ');
    },
    ordered_list(state, node) {
      const start: number = node.attrs.order;
      const width = String(start + node.childCount - 1).length;
      state.renderList(node, ' '.repeat(width + 2), (i) => `${String(start + i).padStart(width)}. `);
    },
    todo_list(state, node) {
      state.renderList(node, '  ', (i) => `- [${node.child(i).attrs.checked ? 'x' : ' '}] `);
    },
    list_item(state, node) {
      state.renderContent(node);
    },
    todo_item(state, node) {
      state.renderContent(node);
    },
    image(state, node) {
      const { src, alt, href } = node.attrs;
      const image = `![${state.esc(alt)}](${String(src).replace(/[()]/g, '\\$&')})`;
      state.write(href ? `[${image}](${href})` : image);
      if (node.content.size) {
        state.ensureNewLine();
        state.write('*');
        state.renderInline(node);
        state.write('*');
      }
      state.closeBlock(node);
    },
    media(state, node) {
      state.write(node.attrs.url);
      state.closeBlock(node);
    },
    mention(state, node) {
      state.text(`@${node.attrs.label}`);
    },
    bookmark() {},
    table: writeTable,
  },
  {
    strong: base.marks.strong!,
    em: base.marks.em!,
    link: base.marks.link!,
    code: base.marks.code!,
    strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
    // Markdown has no syntax for these; the text is kept.
    underline: plain,
    subscript: plain,
    superscript: plain,
    text_color: plain,
    highlight: plain,
    font_size: plain,
    font_family: plain,
  },
);

export function docToMarkdown(doc: Node): string {
  return serializer.serialize(doc, { tightLists: true });
}
