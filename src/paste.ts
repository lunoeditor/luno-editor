const OFFICE_MARKERS = /class="?Mso|mso-|urn:schemas-microsoft-com|docs-internal-guid/i;

function unwrap(el: Element) {
  el.replaceWith(...Array.from(el.childNodes));
}

/** Word writes lists as styled paragraphs; rebuild them as real nested lists. */
function convertWordLists(doc: Document) {
  const paragraphs = Array.from(doc.body.querySelectorAll('p')).filter((p) =>
    /mso-list\s*:\s*l\d/i.test(p.getAttribute('style') ?? ''),
  );
  let stack: Element[] = [];
  for (const p of paragraphs) {
    const level = Number(/level(\d+)/i.exec(p.getAttribute('style') ?? '')?.[1] ?? 1);
    const marker = Array.from(p.querySelectorAll('span')).find((s) =>
      /mso-list\s*:\s*ignore/i.test(s.getAttribute('style') ?? ''),
    );
    const tag = /^\s*(\d+|[a-z]|[ivx]+)[.)]/i.test(marker?.textContent ?? '') ? 'ol' : 'ul';
    marker?.remove();

    if (p.previousElementSibling !== stack[0]) stack = [];
    if (!stack.length) {
      const list = doc.createElement(tag);
      p.before(list);
      stack = [list];
    }
    while (stack.length > level) stack.pop();
    while (stack.length < level) {
      const parent = stack[stack.length - 1]!;
      const item = parent.lastElementChild ?? parent.appendChild(doc.createElement('li'));
      stack.push(item.appendChild(doc.createElement(tag)));
    }
    const item = doc.createElement('li');
    item.append(...Array.from(p.childNodes));
    stack[stack.length - 1]!.appendChild(item);
    p.remove();
  }
}

/** Removes Microsoft Office and Google Docs noise from pasted HTML. */
export function cleanPastedHTML(html: string): string {
  if (!OFFICE_MARKERS.test(html)) return html;
  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('b[id^="docs-internal-guid"]').forEach(unwrap);
  convertWordLists(doc);
  doc.querySelectorAll('style, meta, link, title, xml').forEach((el) => el.remove());
  doc.body.querySelectorAll<HTMLElement>('*').forEach((el) => {
    if (el.tagName.includes(':')) return unwrap(el);
    for (const property of ['font-family', 'font-size', 'line-height']) el.style?.removeProperty(property);
    if (/^Mso/.test(el.className)) el.removeAttribute('class');
  });
  return doc.body.innerHTML;
}
