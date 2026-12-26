import { LunoEditor } from '../src';
import { commands } from './content/reference';
import { find, findAll, onModeChange, pageTheme, showLinkedSection } from './site/common';

const editor = new LunoEditor('#command-editor', {
  theme: pageTheme(),
  data: '<p>Select some of this text, then press Try next to a command.</p>',
});
onModeChange(() => editor.setTheme(pageTheme()));

for (const button of findAll<HTMLButtonElement>('.try')) {
  button.addEventListener('click', () => {
    const name = button.dataset.command as keyof typeof commands;
    const args = commands[name].run!;
    const ran = editor.execute(name, ...args);
    const call = `editor.execute(${[name, ...args].map((a) => JSON.stringify(a)).join(', ')})`;
    // Long arguments, such as an image address, are cut short.
    find('#command-result').textContent = `${call.length > 90 ? `${call.slice(0, 87)}…)` : call} → ${ran}`;
  });
}
showLinkedSection();
