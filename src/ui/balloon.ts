// The floating toolbar shown next to images, tables, links and (in balloon editors) selected text.
import { NodeSelection } from 'prosemirror-state';
import { CellSelection } from 'prosemirror-tables';
import { activeImage, findAncestor, markRange } from '../commands';
import type { LunoEditor } from '../editor';
import type { MessageKey } from '../i18n';
import { h, placeAt } from './dom';
import { altPanel, colorPanel, linkPanel } from './forms';
import type { IconName } from './icons';
import { button, toolbarItems, type ToolbarControl } from './items';

type Kind = 'image' | 'table' | 'link' | 'selection';

interface Target {
  kind: Kind;
  /** Position the balloon is anchored to: a node position, or a text position. */
  pos: number;
  href?: string;
}

export class Balloon {
  readonly element = h('div', { class: 'luno-balloon', role: 'toolbar' });
  private controls: ToolbarControl[] = [];
  private key = '';

  constructor(private editor: LunoEditor) {}

  private detect(): Target | null {
    const { view } = this.editor;
    const { selection, schema } = view.state;
    if (!this.editor.isEditable || !this.editor.element.contains(document.activeElement)) return null;

    const image = activeImage(view.state);
    if (image) return { kind: 'image', pos: image.pos };

    const linkRange = selection.empty ? markRange(selection.$from, schema.marks.link!) : null;
    if (linkRange) return { kind: 'link', pos: linkRange.from, href: linkRange.mark.attrs.href };

    const table = findAncestor(view.state, (n) => n.type.name === 'table');
    const textSelected = !selection.empty && !(selection instanceof NodeSelection) && !(selection instanceof CellSelection);
    if (textSelected && this.editor.options.type === 'balloon') return { kind: 'selection', pos: selection.from };
    return table ? { kind: 'table', pos: table.pos } : null;
  }

  private build(target: Target): ToolbarControl[] {
    const editor = this.editor;
    const text = (label: MessageKey, name: string, ...args: unknown[]) =>
      button(editor, {
        label: editor.t(label),
        run: () => {
          editor.execute(name, ...args);
          editor.focus();
        },
        enabled: () => editor.can(name, ...args),
      });
    const icon = (label: MessageKey, iconName: IconName, run: (anchor: HTMLButtonElement) => void) =>
      button(editor, { label: editor.t(label), icon: iconName, run });
    const popover = (label: MessageKey, iconName: IconName | undefined, content: () => HTMLElement) =>
      button(editor, {
        label: editor.t(label),
        icon: iconName,
        run: (anchor) => editor.popover.toggle(anchor, content),
      });

    switch (target.kind) {
      case 'selection':
        return ['heading', 'bold', 'italic', 'underline', 'strike', 'textColor', 'highlight', 'link', 'bulletList', 'orderedList', 'blockquote']
          .map((name) => toolbarItems[name]!(editor));
      case 'image': {
        const width = (value: string | null, label: string) =>
          button(editor, {
            label,
            run: () => editor.execute('updateImage', { width: value }),
            active: () => activeImage(editor.view.state)?.node.attrs.width === value,
          });
        return [
          ...['alignLeft', 'alignCenter', 'alignRight'].map((name) => toolbarItems[name]!(editor)),
          width('25%', '25%'),
          width('50%', '50%'),
          width('75%', '75%'),
          width(null, '100%'),
          popover('altText', undefined, () => altPanel(editor)),
          popover('link', 'link', () => linkPanel(editor)),
          icon('delete', 'trash', () => {
            const image = activeImage(editor.view.state);
            if (image) editor.view.dispatch(editor.view.state.tr.delete(image.pos, image.pos + image.node.nodeSize));
            editor.focus();
          }),
        ];
      }
      case 'link': {
        const anchor = h('a', { class: 'luno-link-preview', href: target.href, target: '_blank', rel: 'noopener noreferrer' }, target.href!);
        return [
          { element: anchor, update() {} },
          popover('link', 'link', () => linkPanel(editor)),
          icon('unlink', 'unlink', () => {
            editor.execute('unlink');
            editor.focus();
          }),
        ];
      }
      case 'table':
        return [
          text('rowAbove', 'addRowBefore'),
          text('rowBelow', 'addRowAfter'),
          text('deleteRow', 'deleteRow'),
          text('colLeft', 'addColumnBefore'),
          text('colRight', 'addColumnAfter'),
          text('deleteColumn', 'deleteColumn'),
          text('mergeCells', 'mergeCells'),
          text('splitCell', 'splitCell'),
          text('headerRow', 'toggleHeaderRow'),
          text('headerColumn', 'toggleHeaderColumn'),
          popover('cellColor', 'highlight', () => colorPanel(editor, (c) => editor.execute('cellBackground', c))),
          text('deleteTable', 'deleteTable'),
        ];
    }
  }

  update() {
    // A popover opened from the balloon takes focus; leave the balloon as it is.
    if (document.activeElement?.closest('.luno-popover')) return;
    const target = this.detect();
    if (!target) return this.hide();

    const key = `${target.kind}:${target.href ?? ''}`;
    if (key !== this.key) {
      this.key = key;
      this.controls = this.build(target);
      this.element.replaceChildren(...this.controls.map((c) => c.element));
    }
    this.controls.forEach((c) => c.update());
    this.editor.element.appendChild(this.element);
    this.position(target);
  }

  hide() {
    this.key = '';
    this.element.remove();
  }

  private position({ kind, pos }: Target) {
    const { view, element: host } = this.editor;
    try {
      const node = kind === 'image' || kind === 'table' ? view.nodeDOM(pos) : null;
      const rect = node instanceof HTMLElement ? node.getBoundingClientRect() : view.coordsAtPos(pos);
      const above = rect.top - this.element.offsetHeight - 8;
      const fits = above >= host.getBoundingClientRect().top;
      placeAt(this.element, host, rect.left, fits ? above : rect.bottom + 8);
    } catch {
      // No layout available (for example in a test environment).
    }
  }
}
