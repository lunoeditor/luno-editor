<p align="center">
  <img src="assets/logo.svg" width="112" alt="Luno Editor logo">
</p>

<h1 align="center">Luno Editor</h1>

<p align="center">
  <strong>A batteries-included, open-source rich text editor.</strong><br>
  Tables, images, slash commands, mentions, Markdown and HTML, all under the MIT license.
</p>

<p align="center">
  <a href="https://github.com/lunoeditor/luno-editor/actions/workflows/ci.yml"><img src="https://github.com/lunoeditor/luno-editor/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://www.npmjs.com/package/luno-editor"><img src="https://img.shields.io/npm/v/luno-editor.svg" alt="npm version"></a>
  <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license">
  <img src="https://img.shields.io/badge/TypeScript-ready-3178c6.svg" alt="TypeScript">
  <img src="https://img.shields.io/badge/built%20on-ProseMirror-222.svg" alt="Built on ProseMirror">
</p>

<p align="center">
  <a href="https://lunoeditor.github.io/luno-editor/"><strong>Live demo</strong></a> ·
  <a href="https://lunoeditor.github.io/luno-editor/docs.html">Docs</a> ·
  <a href="https://lunoeditor.github.io/luno-editor/api.html">API reference</a> ·
  <a href="./CHANGELOG.md">Changelog</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a> ·
  <a href="./SECURITY.md">Security</a>
</p>

---

<p align="center">
  <img src="assets/screenshots/editor.png" width="860" alt="Luno Editor with its toolbar, headings, to-do list and an image">
</p>

## Why Luno?

- **MIT, everything included.** No premium tier, no license key, no watermark. Ship it in open or closed source.
- **A full UI out of the box.** One line gives you a toolbar, floating menus, find and replace and a status bar.
- **Clean, predictable output.** Semantic HTML backed by a strict document model, plus Markdown both ways.
- **Framework free.** Plain DOM and TypeScript, with bindings for [React](https://github.com/lunoeditor/luno-editor-react), [Vue](https://github.com/lunoeditor/luno-editor-vue), [Svelte](https://github.com/lunoeditor/luno-editor-svelte) and [Solid](https://github.com/lunoeditor/luno-editor-solid).
- **Yours to restyle.** CSS variables all the way down, and [ten ready-made themes](https://github.com/lunoeditor/luno-editor-theme).

## Screenshots

| Slash commands | Table tools |
| --- | --- |
| ![The slash command menu](assets/screenshots/slash-menu.png) | ![The toolbar for editing a table](assets/screenshots/table-tools.png) |
| **Image tools** | **Find and replace** |
| ![Aligning and resizing an image](assets/screenshots/image-tools.png) | ![Find and replace with highlighted matches](assets/screenshots/find-replace.png) |

## Install

```bash
npm install luno-editor
```

## Quick start

```html
<div id="editor"><p>Hello, Luno!</p></div>
```

```ts
import { LunoEditor } from 'luno-editor';
import 'luno-editor/style.css';

const editor = new LunoEditor('#editor', {
  placeholder: 'Write something…',
  onChange: (html) => console.log(html),
});
```

In a form, create it on a `<textarea>` instead: the editor takes the field's place and keeps its value up to date, so the form submits the content.

```ts
new LunoEditor('textarea[name=body]');
```

## Features

| Area | What you get |
| --- | --- |
| **Text** | Bold, italic, underline, strikethrough, sub/superscript, inline code, font family and size, text and background color, clear formatting |
| **Blocks** | Headings, alignment, indentation, block quotes, code blocks, horizontal rules, page breaks |
| **Lists** | Bulleted, numbered and to-do lists with nesting |
| **Links** | Inline editing, open in new tab, auto-linking, bookmarks |
| **Images** | Upload, paste, drag and drop or URL; drag to resize; align, caption, alt text, link |
| **Video** | YouTube and Vimeo embeds |
| **Tables** | Grid picker, add and remove rows and columns, merge and split cells, header rows, cell color, column resizing |
| **Writing** | `/` command menu, `@` mentions, Markdown shortcuts, emoji, special characters, find and replace |
| **Documents** | HTML source view, Markdown import and export, word count, autosave, read-only mode, full screen |
| **Paste** | Cleans up Microsoft Word and Google Docs markup |
| **Interface** | English and Vietnamese, keyboard-navigable toolbar, classic, inline and balloon layouts |

## Editor types

```ts
new LunoEditor('#a', { type: 'classic' }); // toolbar on top (default)
new LunoEditor('#b', { type: 'inline' });  // toolbar appears while focused
new LunoEditor('#c', { type: 'balloon' }); // toolbar appears on selection
```

## Options

| Option | Type | Description |
| --- | --- | --- |
| `data` | `string` | Initial HTML. Defaults to the element's content. |
| `type` | `'classic' \| 'inline' \| 'balloon'` | Layout. |
| `toolbar` | `string[] \| false` | Item names, with `'\|'` as a separator. |
| `language` | `'en' \| 'vi'` | Interface language. |
| `placeholder` | `string` | Shown while the document is empty. |
| `readOnly` | `boolean` | Disables editing. |
| `theme` | `string` | Theme name, used with `luno-editor-theme`. |
| `slashCommands` | `boolean` | The `/` menu. On by default. |
| `statusBar` | `boolean` | Word and character count. On by default for `classic`. |
| `mention` | `{ feed(query) }` | Enables `@` mentions. May return a promise. |
| `upload` | `(file) => Promise<string>` | Stores an image and returns its URL. |
| `maxUploadSize` | `number` | Bytes. Default 10 MB. |
| `autosave` | `{ save(html), delay? }` | Debounced saving. |
| `plugins` | `LunoPlugin[]` | Extensions. |
| `onChange`, `onReady`, `onError` | functions | Callbacks. |

> Without `upload`, images are embedded as data URLs. Provide it in production to keep documents small.

## API

```ts
editor.getData();                 // HTML
editor.setData('<h1>Title</h1>'); // { silent: true } skips the change event
editor.getMarkdown(); // { html: false } leaves HTML tags out
editor.setMarkdown('# Title');
editor.getText();
editor.getStats();                // { words, characters }

editor.execute('heading', 2);
editor.execute('table', 3, 4);
editor.can('undo');
editor.isActive('bold');

editor.setReadOnly(true);
editor.setTheme('midnight');
editor.focus();

const off = editor.on('change', (e) => {}); // change | update | focus | blur | destroy
editor.destroy();
```

## Toolbar

```ts
new LunoEditor('#editor', {
  toolbar: ['undo', 'redo', '|', 'heading', 'bold', 'italic', 'link', '|', 'bulletList', 'table'],
});
```

Available items: `undo` `redo` `heading` `fontFamily` `fontSize` `bold` `italic` `underline` `strike` `code` `subscript` `superscript` `textColor` `highlight` `removeFormat` `alignLeft` `alignCenter` `alignRight` `alignJustify` `bulletList` `orderedList` `todoList` `outdent` `indent` `link` `image` `media` `table` `blockquote` `codeBlock` `horizontalRule` `pageBreak` `bookmark` `specialChars` `emoji` `find` `source` `showBlocks` `fullscreen`

## Shortcuts

`Mod` is <kbd>Ctrl</kbd> on Windows and Linux, <kbd>⌘</kbd> on macOS.

| Keys | Action | Keys | Action |
| --- | --- | --- | --- |
| `Mod+B` / `I` / `U` | Bold, italic, underline | `Mod+K` | Link |
| `Mod+Shift+X` | Strikethrough | `Mod+F` | Find and replace |
| `Mod+E` | Inline code | `Mod+Z` / `Mod+Y` | Undo, redo |
| `Mod+Alt+1…6` | Headings | `Mod+Alt+0` | Paragraph |
| `Mod+Shift+7` / `8` / `9` | Numbered, bulleted, to-do | `Mod+]` / `[` | Indent, outdent |
| `Mod+Shift+L` / `E` / `R` / `J` | Align | `Alt+F10` | Focus the toolbar |

**Markdown as you type:** `# ` heading, `> ` quote, `- ` bullets, `1. ` numbers, `[ ] ` to-do, ` ``` ` then space for code, `---` rule, `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``.

## Extending

A plugin can add commands, toolbar items and ProseMirror plugins.

```ts
import { button, DEFAULT_TOOLBAR, LunoEditor, type LunoPlugin } from 'luno-editor';

const insertDate: LunoPlugin = {
  name: 'insert-date',
  commands: {
    insertDate: () => (state, dispatch) => {
      dispatch?.(state.tr.insertText(new Date().toLocaleDateString()));
      return true;
    },
  },
  toolbarItems: {
    insertDate: (editor) =>
      button(editor, { label: 'Date', run: () => editor.execute('insertDate') }),
  },
};

new LunoEditor('#editor', {
  plugins: [insertDate],
  toolbar: [...DEFAULT_TOOLBAR, 'insertDate'],
});
```

## Security

Incoming HTML is parsed in an inert document and rebuilt from the editor's schema, so unknown elements and event handlers are dropped. Link and image addresses, CSS values and video embeds are checked against allow lists.

The editor runs in the browser, where a user can bypass it. **Always sanitize HTML again on your server** before showing it to other people.

## Not included yet

Real-time collaboration, comments, track changes, revision history, PDF and Word export, spell checking beyond the browser's own, math formulas and AI assistance. Contributions are welcome.

## Family

| Package | Purpose |
| --- | --- |
| **luno-editor** | The editor |
| [luno-editor-theme](https://github.com/lunoeditor/luno-editor-theme) | Ten themes |
| [luno-editor-solid](https://github.com/lunoeditor/luno-editor-solid) | Solid 2 bindings |
| [luno-editor-react](https://github.com/lunoeditor/luno-editor-react) | React bindings |
| [luno-editor-vue](https://github.com/lunoeditor/luno-editor-vue) | Vue 3 bindings |
| [luno-editor-svelte](https://github.com/lunoeditor/luno-editor-svelte) | Svelte 5 bindings |

## Development

```bash
npm install
npm run build
npm run typecheck
npm test
npm run test:e2e   # browser tests, after: npx playwright install
npm run demo       # the demo site
```

Markdown has no syntax for underline, colors or fonts, so `getMarkdown()` writes them as HTML tags and `setMarkdown()` reads them back.

Releasing: bump `version` in `package.json`, then publish a GitHub release. The `Publish to npm` workflow uses [npm trusted publishing](https://docs.npmjs.com/trusted-publishers), so no token is stored. Add this repository and `publish.yml` as a trusted publisher in the package settings on npm, and allow `npm publish`.

## Author

Created and maintained by Lưu Trung Nghĩa ([@nghiaomg](https://github.com/nghiaomg)).

## License

[MIT](./LICENSE)
