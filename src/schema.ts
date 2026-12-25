import { Schema, type DOMOutputSpec, type MarkSpec, type Node, type NodeSpec } from 'prosemirror-model';
import { tableNodes } from 'prosemirror-tables';
import { parseMediaUrl, safeCss, sanitizeImageSrc, sanitizeUrl } from './url';

export const ALIGNMENTS = ['left', 'center', 'right', 'justify'];
export const MAX_INDENT = 8;

const blockAttrs = { align: { default: null }, indent: { default: 0 } };

function readBlockAttrs(dom: HTMLElement) {
  const align = dom.style.textAlign;
  const indent = Number(dom.getAttribute('data-indent')) || 0;
  return {
    align: ALIGNMENTS.includes(align) ? align : null,
    indent: Math.max(0, Math.min(MAX_INDENT, indent)),
  };
}

function writeBlockAttrs(node: Node) {
  const { align, indent } = node.attrs;
  const style: string[] = [];
  if (align) style.push(`text-align: ${align}`);
  if (indent) style.push(`margin-left: ${indent * 2}em`);
  return { style: style.join('; ') || null, 'data-indent': indent || null };
}

function readImage(img: Element | null, wrapper: HTMLElement) {
  const src = sanitizeImageSrc(img?.getAttribute('src'));
  if (!img || !src) return false;
  const align = /luno-image-(left|right|center)|image-style-align-(left|right|center)/.exec(wrapper.className);
  const width = wrapper.style.width || (img as HTMLElement).style.width;
  const link = img.parentElement?.tagName === 'A' ? img.parentElement.getAttribute('href') : null;
  return {
    src,
    alt: img.getAttribute('alt') ?? '',
    width: safeCss(width),
    align: align?.[1] ?? align?.[2] ?? 'center',
    href: sanitizeUrl(link),
  };
}

function captionOf(dom: HTMLElement): HTMLElement {
  return dom.querySelector('figcaption') ?? dom.ownerDocument.createElement('figcaption');
}

const listStyle = (dom: HTMLElement) => safeCss(dom.style.listStyleType);
const listStyleAttr = (style: string | null) => (style ? `list-style-type: ${style}` : null);

const tables = tableNodes({
  tableGroup: 'block',
  cellContent: 'block+',
  cellAttributes: {
    background: {
      default: null,
      getFromDOM: (dom) => safeCss(dom.style.backgroundColor),
      setDOMAttr: (value, attrs) => {
        if (value) attrs.style = `${attrs.style ?? ''}background-color: ${value};`;
      },
    },
  },
});

const nodes: Record<string, NodeSpec> = {
  doc: { content: 'block+' },

  paragraph: {
    content: 'inline*',
    group: 'block',
    attrs: blockAttrs,
    parseDOM: [{ tag: 'p', getAttrs: readBlockAttrs }],
    toDOM: (node) => ['p', writeBlockAttrs(node), 0],
  },

  heading: {
    content: 'inline*',
    group: 'block',
    defining: true,
    attrs: { level: { default: 1 }, ...blockAttrs },
    parseDOM: [1, 2, 3, 4, 5, 6].map((level) => ({
      tag: `h${level}`,
      getAttrs: (dom: HTMLElement) => ({ level, ...readBlockAttrs(dom) }),
    })),
    toDOM: (node) => [`h${node.attrs.level}`, writeBlockAttrs(node), 0],
  },

  blockquote: {
    content: 'block+',
    group: 'block',
    defining: true,
    parseDOM: [{ tag: 'blockquote' }],
    toDOM: () => ['blockquote', 0],
  },

  code_block: {
    content: 'text*',
    marks: '',
    group: 'block',
    code: true,
    defining: true,
    attrs: { language: { default: '' } },
    parseDOM: [
      {
        tag: 'pre',
        preserveWhitespace: 'full',
        getAttrs: (dom) => ({
          language:
            dom.getAttribute('data-language') ||
            dom.querySelector('code')?.className.match(/language-([\w+#-]+)/)?.[1] ||
            '',
        }),
      },
    ],
    toDOM: (node) => [
      'pre',
      { 'data-language': node.attrs.language || null },
      ['code', { class: node.attrs.language ? `language-${node.attrs.language}` : null }, 0],
    ],
  },

  horizontal_rule: { group: 'block', parseDOM: [{ tag: 'hr' }], toDOM: () => ['hr'] },

  page_break: {
    group: 'block',
    atom: true,
    parseDOM: [{ tag: 'div.luno-page-break', priority: 60 }],
    toDOM: () => ['div', { class: 'luno-page-break', style: 'page-break-after: always' }],
  },

  image: {
    content: 'inline*',
    group: 'block',
    draggable: true,
    isolating: true,
    attrs: {
      src: { default: '' },
      alt: { default: '' },
      width: { default: null },
      align: { default: 'center' },
      href: { default: null },
    },
    parseDOM: [
      {
        tag: 'figure.luno-image, figure.image',
        priority: 60,
        contentElement: (dom) => captionOf(dom as HTMLElement),
        getAttrs: (dom) => readImage(dom.querySelector('img'), dom),
      },
      { tag: 'img[src]', getAttrs: (dom) => readImage(dom, dom) },
    ],
    toDOM: (node) => {
      const { src, alt, width, align, href } = node.attrs;
      const figure = { class: `luno-image luno-image-${align}`, style: width ? `width: ${width}` : null };
      const img: DOMOutputSpec = ['img', { src, alt }];
      const media: DOMOutputSpec = href ? ['a', { href }, img] : img;
      return node.content.size ? ['figure', figure, media, ['figcaption', 0]] : ['figure', figure, media];
    },
  },

  media: {
    group: 'block',
    atom: true,
    draggable: true,
    attrs: { url: {} },
    parseDOM: [
      {
        tag: 'figure.luno-media[data-url]',
        priority: 60,
        getAttrs: (dom) => {
          const url = dom.getAttribute('data-url');
          return parseMediaUrl(url) ? { url } : false;
        },
      },
      {
        tag: 'iframe[src]',
        getAttrs: (dom) => {
          const url = dom.getAttribute('src');
          return parseMediaUrl(url) ? { url } : false;
        },
      },
    ],
    toDOM: (node) => {
      const media = parseMediaUrl(node.attrs.url);
      const body: DOMOutputSpec = media
        ? [
            'iframe',
            {
              src: media.embed,
              title: media.provider,
              allow: 'accelerometer; autoplay; encrypted-media; picture-in-picture',
              allowfullscreen: 'true',
              referrerpolicy: 'strict-origin-when-cross-origin',
              loading: 'lazy',
            },
          ]
        : ['span', node.attrs.url];
      return ['figure', { class: 'luno-media', 'data-url': node.attrs.url }, body];
    },
  },

  bullet_list: {
    content: 'list_item+',
    group: 'block list',
    attrs: { style: { default: null } },
    parseDOM: [{ tag: 'ul', getAttrs: (dom) => ({ style: listStyle(dom) }) }],
    toDOM: (node) => ['ul', { style: listStyleAttr(node.attrs.style) }, 0],
  },

  ordered_list: {
    content: 'list_item+',
    group: 'block list',
    attrs: { order: { default: 1 }, style: { default: null }, reversed: { default: false } },
    parseDOM: [
      {
        tag: 'ol',
        getAttrs: (dom) => ({
          order: Number(dom.getAttribute('start') ?? 1),
          style: listStyle(dom),
          reversed: dom.hasAttribute('reversed'),
        }),
      },
    ],
    toDOM: (node) => [
      'ol',
      {
        start: node.attrs.order === 1 ? null : node.attrs.order,
        style: listStyleAttr(node.attrs.style),
        reversed: node.attrs.reversed ? 'reversed' : null,
      },
      0,
    ],
  },

  list_item: {
    content: 'paragraph block*',
    defining: true,
    parseDOM: [{ tag: 'li' }],
    toDOM: () => ['li', 0],
  },

  todo_list: {
    content: 'todo_item+',
    group: 'block list',
    parseDOM: [{ tag: 'ul.luno-todo-list', priority: 60 }],
    toDOM: () => ['ul', { class: 'luno-todo-list' }, 0],
  },

  todo_item: {
    content: 'paragraph block*',
    defining: true,
    attrs: { checked: { default: false } },
    parseDOM: [
      {
        tag: 'li.luno-todo-item',
        priority: 60,
        contentElement: (dom) => (dom as HTMLElement).querySelector<HTMLElement>(':scope > div') ?? (dom as HTMLElement),
        getAttrs: (dom) => ({ checked: dom.getAttribute('data-checked') === 'true' }),
      },
    ],
    toDOM: (node) => [
      'li',
      { class: 'luno-todo-item', 'data-checked': String(node.attrs.checked) },
      ['input', { type: 'checkbox', disabled: 'disabled', checked: node.attrs.checked ? 'checked' : null }],
      ['div', 0],
    ],
  },

  ...tables,

  text: { group: 'inline' },

  hard_break: {
    inline: true,
    group: 'inline',
    selectable: false,
    linebreakReplacement: true,
    leafText: () => '\n',
    parseDOM: [{ tag: 'br' }],
    toDOM: () => ['br'],
  },

  mention: {
    inline: true,
    group: 'inline',
    atom: true,
    attrs: { id: {}, label: {} },
    leafText: (node) => `@${node.attrs.label}`,
    parseDOM: [
      {
        tag: 'span.luno-mention[data-mention-id]',
        priority: 60,
        getAttrs: (dom) => ({
          id: dom.getAttribute('data-mention-id'),
          label: (dom.textContent ?? '').replace(/^@/, ''),
        }),
      },
    ],
    toDOM: (node) => ['span', { class: 'luno-mention', 'data-mention-id': node.attrs.id }, `@${node.attrs.label}`],
  },

  bookmark: {
    inline: true,
    group: 'inline',
    atom: true,
    attrs: { id: {} },
    parseDOM: [{ tag: 'a.luno-bookmark[id]', priority: 60, getAttrs: (dom) => ({ id: dom.id }) }],
    toDOM: (node) => ['a', { class: 'luno-bookmark', id: node.attrs.id }],
  },
};

/** A mark whose single attribute is a CSS value. */
function cssMark(attr: string, property: string): MarkSpec {
  return {
    attrs: { [attr]: {} },
    parseDOM: [
      {
        style: property,
        getAttrs: (value) => {
          const safe = safeCss(value);
          return safe ? { [attr]: safe } : false;
        },
      },
    ],
    toDOM: (mark) => ['span', { style: `${property}: ${mark.attrs[attr]}` }, 0],
  };
}

const marks: Record<string, MarkSpec> = {
  link: {
    attrs: { href: {}, title: { default: null }, target: { default: null } },
    inclusive: false,
    parseDOM: [
      {
        tag: 'a[href]',
        getAttrs: (dom) => {
          const href = sanitizeUrl(dom.getAttribute('href'));
          if (!href) return false;
          return {
            href,
            title: dom.getAttribute('title'),
            target: dom.getAttribute('target') === '_blank' ? '_blank' : null,
          };
        },
      },
    ],
    toDOM: ({ attrs }) => [
      'a',
      {
        href: attrs.href,
        title: attrs.title,
        target: attrs.target,
        rel: attrs.target ? 'noopener noreferrer' : null,
      },
      0,
    ],
  },

  text_color: cssMark('color', 'color'),
  font_size: cssMark('size', 'font-size'),
  font_family: cssMark('family', 'font-family'),

  highlight: {
    attrs: { color: { default: '#fff59d' } },
    parseDOM: [
      { tag: 'mark', getAttrs: (dom) => ({ color: safeCss(dom.style.backgroundColor) ?? '#fff59d' }) },
      {
        tag: 'span',
        consuming: false,
        getAttrs: (dom) => {
          const color = safeCss(dom.style.backgroundColor);
          return color && color !== 'transparent' ? { color } : false;
        },
      },
    ],
    toDOM: (mark) => ['mark', { style: `background-color: ${mark.attrs.color}` }, 0],
  },

  strong: {
    parseDOM: [
      { tag: 'strong' },
      // Google Docs wraps whole documents in <b style="font-weight: normal">.
      { tag: 'b', getAttrs: (dom) => dom.style.fontWeight !== 'normal' && null },
      { style: 'font-weight=400', clearMark: (mark) => mark.type.name === 'strong' },
      { style: 'font-weight', getAttrs: (value) => /^(bold(er)?|[6-9]\d{2})$/.test(value) && null },
    ],
    toDOM: () => ['strong', 0],
  },

  em: {
    parseDOM: [{ tag: 'i' }, { tag: 'em' }, { style: 'font-style=italic' }],
    toDOM: () => ['em', 0],
  },

  underline: {
    parseDOM: [
      { tag: 'u' },
      { style: 'text-decoration', consuming: false, getAttrs: (v) => v.includes('underline') && null },
    ],
    toDOM: () => ['u', 0],
  },

  strike: {
    parseDOM: [
      { tag: 's' },
      { tag: 'del' },
      { tag: 'strike' },
      { style: 'text-decoration', consuming: false, getAttrs: (v) => v.includes('line-through') && null },
    ],
    toDOM: () => ['s', 0],
  },

  subscript: { excludes: 'subscript superscript', parseDOM: [{ tag: 'sub' }], toDOM: () => ['sub', 0] },
  superscript: { excludes: 'subscript superscript', parseDOM: [{ tag: 'sup' }], toDOM: () => ['sup', 0] },
  code: { parseDOM: [{ tag: 'code' }], toDOM: () => ['code', 0] },
};

export const schema = new Schema({ nodes, marks });
