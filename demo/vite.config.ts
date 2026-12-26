/// <reference types="node" />
import MarkdownIt from 'markdown-it';
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { commandGroups, commands, events, functions, methodGroups, methods, options, properties, toolbarItems } from './content/reference.ts';
import { codeBlock } from './site/highlight.ts';

const here = import.meta.dirname;
const version: string = JSON.parse(readFileSync(resolve(here, '../package.json'), 'utf8')).version;

// Inlined, because the dev server cannot reach a file above the site's folder by a relative address.
const logo = `data:image/svg+xml,${encodeURIComponent(readFileSync(resolve(here, '../assets/logo.svg'), 'utf8'))}`;
const slug = (text: string) => text.toLowerCase().replace(/[^\w]+/g, '-').replace(/^-|-$/g, '');
const escapeHTML = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const markdown = new MarkdownIt({ html: true });
markdown.renderer.rules.fence = (tokens, i) => codeBlock(tokens[i]!.content, tokens[i]!.info.trim() || 'text');
markdown.renderer.rules.table_open = () => '<div class="table" tabindex="0"><table>';
markdown.renderer.rules.table_close = () => '</table></div>';
const inline = (text: string) => markdown.renderInline(text);

const heading = (level: 2 | 3, text: string, id = slug(text)) =>
  `<h${level} id="${id}">${inline(text)}<a class="anchor" href="#${id}" aria-label="Link to ${escapeHTML(text.replace(/`/g, ''))}">#</a></h${level}>`;

const table = (head: string[], rows: string[][]) =>
  `<div class="table" tabindex="0"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;

const code = (text: string) => `<code>${escapeHTML(text)}</code>`;

function guide(): string {
  const source = readFileSync(resolve(here, 'content/guide.md'), 'utf8');
  return markdown.render(source).replace(/<h([23])>(.*?)<\/h\1>/g, (_, level: string, text: string) => heading(level === '2' ? 2 : 3, text, slug(text)));
}

function reference(): string {
  const member = (name: string, signature: string, text: string) =>
    `<div class="member" id="${name}"><pre><code>${escapeHTML(signature)}</code></pre><p>${inline(text)}</p></div>`;
  return [
    heading(2, 'Constructor'),
    codeBlock("new LunoEditor(target: HTMLElement | string, options?: LunoOptions)", 'ts'),
    heading(2, 'Options'),
    ...Object.entries(options).map(([name, o]) =>
      member(`option-${name}`, `${name}?: ${o.type}`, `${o.text} <span class="initial">Default: ${o.initial}.</span>`),
    ),
    heading(2, 'Methods'),
    ...methodGroups.flatMap(([group, names]) => [
      heading(3, group, `methods-${slug(group)}`),
      ...names.map((name) => member(name, methods[name].signature, methods[name].text)),
    ]),
    heading(2, 'Properties'),
    table(['Property', 'Description'], Object.values(properties).map((p) => [code(p.signature), inline(p.text)])),
    heading(2, 'Events'),
    table(['Event', 'When'], Object.entries(events).map(([name, text]) => [code(name), text])),
    '<section class="commands">',
    heading(2, 'Commands'),
    `<p>Run any of these with <code>editor.execute(name, ...args)</code>. Press <strong>Try</strong> to run one on the editor below, on whatever you have selected.</p><div id="command-playground"><div id="command-editor"></div><p id="command-result" role="status"></p></div>`,
    ...commandGroups.flatMap(([group, names]) => [
      heading(3, group, `commands-${slug(group)}`),
      table(
        ['Command', 'Description', 'Run'],
        names.map((name) => {
          const command = commands[name];
          const button = command.run ? `<button type="button" class="try" data-command="${name}" aria-label="Try ${name}">Try</button>` : '';
          const args = command.args ? `<br><small>${code(command.args)}</small>` : '';
          return [code(name) + args, inline(command.text), button];
        }),
      ),
    ]),
    '</section>',
    heading(2, 'Toolbar items'),
    table(['Name', 'Item'], toolbarItems.map(([name, text]) => [code(name), text])),
    heading(2, 'Functions and values'),
    ...functions.flatMap(([group, members]) => [
      heading(3, group, slug(group)),
      ...members.map((m) => member(m.signature.match(/^\w+/)![0], m.signature, m.text)),
    ]),
  ].join('\n');
}

const nav = (page: string) => {
  const link = (href: string, label: string, name: string) =>
    `<a href="${href}"${page === name ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  <a class="brand" href="./index.html"><img src="../assets/logo.svg" width="26" height="26" alt="" /> Luno <sup>v${version}</sup></a>
  <nav aria-label="Site">
    ${link('./index.html#playground', 'Playground', 'playground')}
    ${link('./docs.html', 'Docs', 'docs.html')}
    ${link('./api.html', 'API', 'api.html')}
    <a class="out" href="https://github.com/lunoeditor/luno-editor">GitHub ↗</a>
    <a href="https://www.npmjs.com/package/luno-editor">npm ↗</a>
  </nav>
  <button type="button" id="search-open" aria-haspopup="dialog">Search <kbd>Ctrl K</kbd></button>
  <button type="button" id="mode" aria-label="Switch between light and dark">◐</button>
</header>
<dialog id="search" aria-label="Search the documentation">
  <input type="search" placeholder="Search docs and API…" aria-label="Search docs and API" />
  <ul></ul>
</dialog>`;
};

const footer = `<footer class="footer">
  <p>MIT license · Built on <a href="https://prosemirror.net">ProseMirror</a> · Made by <a href="https://github.com/nghiaomg">nghiaomg</a></p>
  <nav aria-label="Project">
    <a href="https://github.com/lunoeditor/luno-editor/blob/main/CHANGELOG.md">Changelog</a>
    <a href="https://github.com/lunoeditor/luno-editor/blob/main/CONTRIBUTING.md">Contributing</a>
    <a href="https://github.com/lunoeditor/luno-editor/blob/main/SECURITY.md">Security</a>
    <a href="https://github.com/lunoeditor">All packages</a>
  </nav>
</footer>`;

/** Everything the search box can jump to. */
function searchIndex(): { title: string; hint: string; href: string }[] {
  const titles = [...readFileSync(resolve(here, 'content/guide.md'), 'utf8').matchAll(/^## (.+)$/gm)].map((m) => m[1]!);
  return [
    ...titles.map((title) => ({ title, hint: 'Guide', href: `./docs.html#${slug(title)}` })),
    ...Object.keys(options).map((name) => ({ title: name, hint: 'Option', href: `./api.html#option-${name}` })),
    ...Object.keys(methods).map((name) => ({ title: `${name}()`, hint: 'Method', href: `./api.html#${name}` })),
    ...commandGroups.flatMap(([group, names]) =>
      names.map((name) => ({ title: name, hint: 'Command', href: `./api.html#commands-${slug(group)}` })),
    ),
    ...functions.flatMap(([, members]) =>
      members.map((m) => ({ title: m.signature.match(/^\w+/)![0], hint: 'Function', href: `./api.html#${m.signature.match(/^\w+/)![0]}` })),
    ),
  ];
}

/** Fills the page shells with the header, footer and documentation, so they are plain HTML. */
function pages(): Plugin {
  return {
    name: 'luno-site',
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        const page = basename(context.filename);
        return html
          .replace('<!--header-->', () => nav(page))
          .replace('<!--footer-->', () => footer)
          .replace('<!--guide-->', () => guide())
          .replace('<!--reference-->', () => reference())
          .replace('<!--search-index-->', () => `<script type="application/json" id="search-index">${JSON.stringify(searchIndex()).replace(/</g, '\\u003c')}</script>`)
          .replaceAll('../assets/logo.svg', logo);
      },
    },
    handleHotUpdate({ file, server }) {
      if (file.endsWith('.md') || file.endsWith('reference.ts')) server.ws.send({ type: 'full-reload' });
    },
  };
}

export default defineConfig({
  plugins: [pages()],
  build: {
    rolldownOptions: { input: ['index.html', 'docs.html', 'api.html'].map((page) => resolve(here, page)) },
  },
});
