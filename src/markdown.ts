import MarkdownIt from 'markdown-it';
import { defaultMarkdownSerializer, MarkdownSerializer, type MarkdownSerializerState } from 'prosemirror-markdown';
import type { Mark, Node } from 'prosemirror-model';
import { safeCss } from './url';

const markdownIt = new MarkdownIt('default', { html: false, linkify: true });

/**
 * Formatting that Markdown cannot express travels as HTML. Raw HTML stays off: only these
 * exact tags are read back, and they are rebuilt from a checked style value.
 */
const INLINE_TAG = /^<(\/)?(u|sub|sup|mark|span)(?: style="(color|background-color|font-size|font-family): ([^"<>]*)")?>/;

markdownIt.inline.ruler.before('autolink', 'luno_tags', (state, silent) => {
  if (state.src.charCodeAt(state.pos) !== 0x3c) return false;
  const match = INLINE_TAG.exec(state.src.slice(state.pos));
  if (!match) return false;
  const [all, closing, tag, property, raw] = match;
  let style = '';
  if (property) {
    const value = safeCss(raw!.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
    if (closing || !value) return false;
    style = ` style="${property}: ${escapeAttribute(value)}"`;
  }
  if (!silent) state.push('html_inline', '', 0).content = `<${closing ?? ''}${tag}${style}>`;
  state.pos += all.length;
  return true;
});

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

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

function writeTable(serializer: MarkdownSerializer, state: MarkdownSerializerState, table: Node) {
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

function createSerializer(html: boolean): MarkdownSerializer {
  const tag = (name: string, property?: string, attr?: string) => {
    if (!html) return plain;
    return {
      open: (_state: MarkdownSerializerState, mark: Mark) =>
        property ? `<${name} style="${property}: ${escapeAttribute(String(mark.attrs[attr!]))}">` : `<${name}>`,
      close: `</${name}>`,
      mixable: true,
      expelEnclosingWhitespace: true,
    };
  };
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
    table: (state, node) => writeTable(serializer, state, node),
  },
  {
    strong: base.marks.strong!,
    em: base.marks.em!,
    link: base.marks.link!,
    code: base.marks.code!,
    strike: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
    // Markdown has no syntax for these.
    underline: tag('u'),
    subscript: tag('sub'),
    superscript: tag('sup'),
    text_color: tag('span', 'color', 'color'),
    highlight: tag('mark', 'background-color', 'color'),
    font_size: tag('span', 'font-size', 'size'),
    font_family: tag('span', 'font-family', 'family'),
  },
  // Text that merely looks like one of those tags stays text.
  html ? { escapeExtraCharacters: /<(?=\/?(?:u|sub|sup|mark|span)\b)/g } : {},
  );
  return serializer;
}

const withHTML = createSerializer(true);
const plainText = createSerializer(false);

export interface MarkdownOptions {
  /** Write underline, sub/superscript, colors and fonts as HTML tags (default). `false` drops them. */
  html?: boolean;
}

export function docToMarkdown(doc: Node, { html = true }: MarkdownOptions = {}): string {
  return (html ? withHTML : plainText).serialize(doc, { tightLists: true });
}
