import type { LunoEditor } from '../editor';
import { h } from './dom';
import type { ToolbarControl, ToolbarItem } from './items';

export function createToolbar(editor: LunoEditor, names: string[], registry: Record<string, ToolbarItem>) {
  const element = h('div', { class: 'luno-toolbar', role: 'toolbar', 'aria-label': editor.t('toolbar') });
  const controls: ToolbarControl[] = [];

  for (const name of names) {
    if (name === '|') {
      element.append(h('span', { class: 'luno-separator', role: 'separator' }));
      continue;
    }
    const factory = registry[name];
    if (!factory) throw new Error(`Unknown toolbar item "${name}"`);
    const control = factory(editor);
    control.element.dataset.item = name;
    controls.push(control);
    element.append(control.element);
  }

  // One tab stop for the whole toolbar; arrow keys move inside it.
  const items = controls.map((c) => c.element);
  items.forEach((item, i) => (item.tabIndex = i === 0 ? 0 : -1));
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') return editor.focus();
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const enabled = items.filter((item) => !(item as HTMLButtonElement).disabled);
    const index = enabled.indexOf(event.target as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    enabled[(index + (event.key === 'ArrowRight' ? 1 : -1) + enabled.length) % enabled.length]!.focus();
  });

  return {
    element,
    update: () => controls.forEach((c) => c.update()),
    focus: () => items.find((item) => !(item as HTMLButtonElement).disabled)?.focus(),
  };
}
