import { DOMParser as ModelParser, DOMSerializer, type Node, type Schema } from 'prosemirror-model';

/** Parses into an inert document, so scripts and event handlers in the input never run. */
export function parseHTML(html: string, schema: Schema): Node {
  const dom = new window.DOMParser().parseFromString(html, 'text/html');
  return ModelParser.fromSchema(schema).parse(dom.body);
}

/** Column widths live on the cells; repeat them as a <colgroup> so published HTML keeps them. */
function addColumnWidths(root: HTMLElement) {
  root.querySelectorAll('table').forEach((table) => {
    const firstRow = table.querySelector('tr');
    if (!firstRow) return;
    const widths: (string | null)[] = [];
    for (const cell of Array.from(firstRow.children)) {
      const values = cell.getAttribute('data-colwidth')?.split(',') ?? [];
      const span = Number(cell.getAttribute('colspan') ?? 1);
      for (let i = 0; i < span; i++) widths.push(values[i] && values[i] !== '0' ? values[i]! : null);
    }
    if (!widths.some(Boolean)) return;
    const group = table.ownerDocument.createElement('colgroup');
    for (const width of widths) {
      const col = table.ownerDocument.createElement('col');
      if (width) col.setAttribute('style', `width: ${width}px`);
      group.appendChild(col);
    }
    table.prepend(group);
  });
}

export function isEmptyDoc(doc: Node): boolean {
  const first = doc.firstChild;
  return (
    doc.childCount === 1 &&
    !!first &&
    first.type.name === 'paragraph' &&
    first.content.size === 0 &&
    !first.attrs.align &&
    !first.attrs.indent
  );
}

export function serializeHTML(doc: Node): string {
  if (isEmptyDoc(doc)) return '';
  const target = window.document.implementation.createHTMLDocument('');
  const container = target.createElement('div');
  DOMSerializer.fromSchema(doc.type.schema).serializeFragment(doc.content, { document: target }, container);
  addColumnWidths(container);
  return container.innerHTML;
}

/** Indents block elements for source mode; inline content and <pre> are left untouched. */
export function formatHTML(html: string): string {
  const container = /^<\/?(ul|ol|li|blockquote|table|colgroup|tbody|thead|tr|td|th|figure|div)\b/;
  const textBlock = /^<\/?(p|h[1-6]|figcaption)\b/;
  const voidBlock = /^<(hr|col)\b/;
  let out = '';
  let depth = 0;
  const newline = () => {
    if (out && !out.endsWith('\n')) out += '\n';
  };
  const indent = () => {
    if (!out || out.endsWith('\n')) out += '  '.repeat(depth);
  };

  for (const token of html.split(/(<pre[\s\S]*?<\/pre>|<[^>]+>)/).filter(Boolean)) {
    const closing = token.startsWith('</');
    if (token.startsWith('<pre')) {
      newline();
      out += `${token}\n`;
    } else if (container.test(token)) {
      newline();
      if (closing) depth = Math.max(0, depth - 1);
      indent();
      out += `${token}\n`;
      if (!closing) depth++;
    } else if (textBlock.test(token)) {
      if (closing) out += `${token}\n`;
      else {
        newline();
        indent();
        out += token;
      }
    } else if (voidBlock.test(token)) {
      newline();
      indent();
      out += `${token}\n`;
    } else {
      indent();
      out += token;
    }
  }
  return out.trim();
}
