import type { Node } from 'prosemirror-model';
import { NodeSelection } from 'prosemirror-state';
import type { EditorView, NodeView, ViewMutationRecord } from 'prosemirror-view';
import { h } from './ui/dom';

type GetPos = () => number | undefined;

class ImageView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private frame: HTMLElement;
  private image: HTMLImageElement;
  private node: Node;

  constructor(node: Node, private view: EditorView, private getPos: GetPos) {
    this.node = node;
    this.image = h('img');
    const handle = h('span', { class: 'luno-resize-handle' });
    this.frame = h('div', { class: 'luno-image-frame', contenteditable: 'false' }, this.image, handle);
    this.contentDOM = h('figcaption');
    this.dom = h('figure', {}, this.frame, this.contentDOM);
    this.apply();

    this.image.addEventListener('mousedown', (event) => {
      event.preventDefault();
      this.select();
      view.focus();
    });
    handle.addEventListener('pointerdown', (event) => this.startResize(event, handle));
  }

  private select() {
    const pos = this.getPos();
    if (pos === undefined) return;
    this.view.dispatch(this.view.state.tr.setSelection(NodeSelection.create(this.view.state.doc, pos)));
  }

  private startResize(event: PointerEvent, handle: HTMLElement) {
    if (!this.view.editable) return;
    event.preventDefault();
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = this.dom.getBoundingClientRect().width;
    const available = this.dom.parentElement!.clientWidth;
    // A centred image grows on both sides; a right-aligned one grows leftwards.
    const factor = { center: 2, right: -1, left: 1 }[this.node.attrs.align as 'center'] ?? 1;
    let percent = 0;
    const move = (e: PointerEvent) => {
      const width = startWidth + (e.clientX - startX) * factor;
      percent = Math.round(Math.max(10, Math.min(100, (width / available) * 100)));
      this.dom.style.width = `${percent}%`;
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      const pos = this.getPos();
      if (!percent || pos === undefined) return;
      const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, width: `${percent}%` });
      this.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
  }

  private apply() {
    const { src, alt, width, align } = this.node.attrs;
    // Toggle classes one by one: ProseMirror keeps its own "selected" class on this element.
    this.dom.classList.add('luno-image');
    for (const side of ['left', 'center', 'right']) this.dom.classList.toggle(`luno-image-${side}`, side === align);
    this.dom.style.width = width ?? '';
    if (this.image.getAttribute('src') !== src) this.image.setAttribute('src', src);
    this.image.alt = alt;
    this.dom.classList.toggle('luno-image-has-caption', this.node.content.size > 0);
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.apply();
    return true;
  }

  stopEvent(event: Event) {
    return event.type !== 'dragstart' && this.frame.contains(event.target as globalThis.Node);
  }

  ignoreMutation(mutation: ViewMutationRecord) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

class TodoItemView implements NodeView {
  dom: HTMLElement;
  contentDOM: HTMLElement;
  private checkbox: HTMLInputElement;
  private node: Node;

  constructor(node: Node, view: EditorView, getPos: GetPos) {
    this.node = node;
    this.checkbox = h('input', { type: 'checkbox', contenteditable: 'false' });
    this.contentDOM = h('div');
    this.dom = h('li', { class: 'luno-todo-item' }, this.checkbox, this.contentDOM);
    this.apply();
    this.checkbox.addEventListener('mousedown', (event) => event.preventDefault());
    this.checkbox.addEventListener('change', () => {
      const pos = getPos();
      if (!view.editable || pos === undefined) return this.apply();
      view.dispatch(
        view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, checked: this.checkbox.checked }),
      );
    });
  }

  private apply() {
    this.checkbox.checked = this.node.attrs.checked;
    // The checkbox is named after its own line.
    this.checkbox.setAttribute('aria-label', this.node.firstChild?.textContent || '☐');
    this.dom.setAttribute('data-checked', String(this.node.attrs.checked));
  }

  update(node: Node) {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.apply();
    return true;
  }

  stopEvent(event: Event) {
    return event.target === this.checkbox;
  }

  ignoreMutation(mutation: ViewMutationRecord) {
    return mutation.type !== 'selection' && !this.contentDOM.contains(mutation.target);
  }
}

export const nodeViews = {
  image: (node: Node, view: EditorView, getPos: GetPos) => new ImageView(node, view, getPos),
  todo_item: (node: Node, view: EditorView, getPos: GetPos) => new TodoItemView(node, view, getPos),
};
