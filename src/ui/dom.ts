type Attributes = Record<string, string | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attributes = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children);
  return element;
}

/** Positions an absolutely placed child of `host` at viewport coordinates, keeping it inside horizontally. */
export function placeAt(element: HTMLElement, host: HTMLElement, clientX: number, clientY: number) {
  const bounds = host.getBoundingClientRect();
  const maxLeft = Math.max(4, bounds.width - element.offsetWidth - 4);
  element.style.left = `${Math.max(4, Math.min(clientX - bounds.left, maxLeft))}px`;
  element.style.top = `${clientY - bounds.top}px`;
}

/** One floating panel at a time, closed by Escape or a press outside it. */
export class Popover {
  private element: HTMLElement | null = null;
  private anchor: HTMLElement | null = null;
  private outside = (event: Event) => {
    const path = event.composedPath();
    if (this.element && !path.includes(this.element) && !(this.anchor && path.includes(this.anchor))) this.close();
  };

  constructor(private host: HTMLElement) {}

  toggle(anchor: HTMLElement, content: () => HTMLElement) {
    if (this.anchor === anchor) return this.close();
    this.open(anchor, content());
  }

  open(anchor: HTMLElement, content: HTMLElement, label = anchor.getAttribute('aria-label')) {
    this.close();
    const element = h('div', { class: 'luno-popover', role: 'dialog', 'aria-label': label }, content);
    const rect = anchor.getBoundingClientRect();
    this.host.appendChild(element);
    placeAt(element, this.host, rect.left, rect.bottom + 4);
    element.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      this.close();
      anchor.focus();
    });
    document.addEventListener('mousedown', this.outside, true);
    this.element = element;
    this.anchor = anchor;
    element.querySelector<HTMLElement>('input:not([type=file]), button')?.focus();
  }

  close() {
    document.removeEventListener('mousedown', this.outside, true);
    this.element?.remove();
    this.element = null;
    this.anchor = null;
  }
}
