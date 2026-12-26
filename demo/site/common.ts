// Shared by every page: light and dark, copy buttons, search and the table of contents.
import '../../src/styles/luno.css';
import 'luno-editor-theme/all.css';
import './site.css';

export const find = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
export const findAll = <T extends Element = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

export const isDark = () => document.documentElement.dataset.mode === 'dark';
/** The editor theme that matches the page. */
export const pageTheme = () => (isDark() ? 'midnight' : 'aurora');

const modeListeners: (() => void)[] = [];
export const onModeChange = (listener: () => void) => void modeListeners.push(listener);

find('#mode').addEventListener('click', () => {
  const mode = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.mode = mode;
  localStorage.setItem('luno-mode', mode);
  modeListeners.forEach((listener) => listener());
});

document.addEventListener('click', (event) => {
  const button = (event.target as Element).closest('.copy');
  if (!button) return;
  const text = button.parentElement!.querySelector('code')!.textContent ?? '';
  navigator.clipboard.writeText(text).then(
    () => (button.textContent = 'Copied'),
    () => (button.textContent = 'Press Ctrl C'),
  );
  setTimeout(() => (button.textContent = 'Copy'), 1600);
});

/** Editors grow once they are built, so a linked section has to be found again. */
export function showLinkedSection() {
  document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' });
}

// The header takes the hero's night colors until the page is scrolled.
if (document.body.classList.contains('home')) {
  const header = find('.topbar');
  const update = () => header.toggleAttribute('data-night', scrollY < find('.hero').offsetHeight - header.offsetHeight);
  addEventListener('scroll', update, { passive: true });
  update();
}

// ---- search ----------------------------------------------------------------

const dialog = find<HTMLDialogElement>('#search');
const input = find<HTMLInputElement>('#search input');
const results = find('#search ul');
const index: { title: string; hint: string; href: string }[] = JSON.parse(find('#search-index').textContent!);

function search() {
  const needle = input.value.trim().toLowerCase();
  const matches = index
    .filter((entry) => entry.title.toLowerCase().includes(needle))
    // Titles that start with the query come first.
    .sort((a, b) => Number(!a.title.toLowerCase().startsWith(needle)) - Number(!b.title.toLowerCase().startsWith(needle)))
    .slice(0, 12);
  results.replaceChildren(
    ...matches.map((entry) => {
      const item = document.createElement('li');
      const link = item.appendChild(document.createElement('a'));
      link.href = entry.href;
      link.textContent = entry.title;
      link.appendChild(document.createElement('small')).textContent = entry.hint;
      return item;
    }),
  );
  if (!matches.length) results.innerHTML = '<li class="empty">Nothing found</li>';
}

function openSearch() {
  if (dialog.open) return;
  input.value = '';
  search();
  dialog.showModal();
}

find('#search-open').addEventListener('click', openSearch);
input.addEventListener('input', search);
input.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') results.querySelector('a')?.click();
});
dialog.addEventListener('click', (event) => {
  // A link was followed, or the backdrop was pressed.
  if (event.target === dialog || (event.target as Element).closest('a')) dialog.close();
});
document.addEventListener('keydown', (event) => {
  // Inside an editor, Ctrl K belongs to the editor's link dialog.
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' && !(event.target as Element).closest('.luno')) {
    event.preventDefault();
    openSearch();
  }
});

// ---- table of contents -----------------------------------------------------

const toc = document.querySelector('.toc nav');
if (toc) {
  const headings = findAll('.prose h2, .prose h3');
  for (const heading of headings) {
    const link = toc.appendChild(document.createElement('a'));
    link.href = `#${heading.id}`;
    link.textContent = heading.firstChild!.textContent;
    // The "#" anchor is the last child; keep the rest of the title.
    link.textContent = [...heading.childNodes].slice(0, -1).map((n) => n.textContent).join('');
    link.dataset.level = heading.tagName;
  }
  const mark = () => {
    const current = headings.filter((h) => h.getBoundingClientRect().top < 120).at(-1) ?? headings[0];
    for (const link of toc.querySelectorAll('a')) {
      if (link.hash === `#${current?.id}`) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
  // Folded by default on small screens.
  if (matchMedia('(max-width: 900px)').matches) find<HTMLDetailsElement>('.toc').open = false;
}
