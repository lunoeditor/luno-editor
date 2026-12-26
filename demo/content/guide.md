## Installation

```bash
npm install luno-editor
```

Add the themes if you want more than the default look:

```bash
npm install luno-editor-theme
```

Luno ships as ES modules with TypeScript types. It needs a bundler, or anything else that resolves npm imports.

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

The element's content becomes the document. Pass `data` to start from something else.

### In a form

Create the editor on a `<textarea>`. It takes the field's place, keeps the value up to date so the form submits it, and gives the field back on `destroy()`.

```html
<form method="post">
  <label for="body">Message</label>
  <textarea id="body" name="body"></textarea>
  <button>Send</button>
</form>
```

```ts
new LunoEditor('#body');
```

## Editor types

`classic` keeps the toolbar on top. `inline` shows it while the editor has focus. `balloon` shows a small toolbar next to selected text.

```ts
new LunoEditor('#a', { type: 'classic' });
new LunoEditor('#b', { type: 'inline' });
new LunoEditor('#c', { type: 'balloon' });
```

Click into this `inline` editor:

<div class="example" data-example="inline"></div>

Select some words in this `balloon` editor:

<div class="example" data-example="balloon"></div>

## Toolbar

List the items you want, with `'|'` between groups. Every name is in the [API reference](./api.html#toolbar-items).

```ts
new LunoEditor('#editor', {
  toolbar: ['undo', 'redo', '|', 'heading', 'bold', 'italic', 'link', '|', 'bulletList', 'table'],
});
```

<div class="example" data-example="toolbar"></div>

To add to the default toolbar, spread it:

```ts
import { DEFAULT_TOOLBAR, LunoEditor } from 'luno-editor';

new LunoEditor('#editor', { toolbar: DEFAULT_TOOLBAR.filter((item) => item !== 'emoji') });
```

On phones the toolbar is one row that swipes sideways.

## Content

HTML is the native format. Markdown works both ways.

```ts
import { LunoEditor } from 'luno-editor';

const editor = new LunoEditor('#editor');

editor.setData('<h1>Title</h1><p>Text</p>');
const html = editor.getData();

editor.setMarkdown('# Title\n\n- one\n- two');
const markdown = editor.getMarkdown();
```

Markdown has no syntax for underline, subscript, superscript, colors or fonts, so `getMarkdown()` writes them as HTML tags and `setMarkdown()` reads them back. Pass `{ html: false }` to leave them out.

## Images and uploads

Images can be uploaded, pasted, dropped or added by address. Without an `upload` function they are embedded as data URLs, which makes documents large. Provide one in production:

```ts
new LunoEditor('#editor', {
  maxUploadSize: 5 * 1024 * 1024,
  upload: async (file) => {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch('/api/images', { method: 'POST', body });
    if (!response.ok) throw new Error(response.statusText);
    const { url } = await response.json();
    return url;
  },
});
```

## Slash commands and mentions

Type `/` on an empty line to insert a block. Turn it off with `slashCommands: false`.

`@` mentions are on when you give a `mention` feed. The feed may return a promise.

```ts
const people = [
  { id: 'maya', label: 'Maya' },
  { id: 'noah', label: 'Noah' },
];

new LunoEditor('#editor', {
  mention: {
    feed: (query) => people.filter((p) => p.label.toLowerCase().startsWith(query.toLowerCase())),
  },
});
```

Try `/` and `@` here:

<div class="example" data-example="mention"></div>

## Markdown shortcuts

| Type | Result |
| --- | --- |
| `# ` to `###### ` | Headings |
| `> ` | Block quote |
| `- ` or `* ` | Bulleted list |
| `1. ` | Numbered list |
| `[ ] ` | To-do list |
| three backticks, then space | Code block |
| `---` | Horizontal rule |
| `**bold**`, `*italic*`, `~~strike~~` | Formatting |

## Keyboard shortcuts

`Mod` is <kbd>Ctrl</kbd> on Windows and Linux, <kbd>⌘</kbd> on macOS.

| Keys | Action |
| --- | --- |
| `Mod+B`, `Mod+I`, `Mod+U` | Bold, italic, underline |
| `Mod+Shift+X`, `Mod+E` | Strikethrough, inline code |
| `Mod+K`, `Mod+F` | Link, find and replace |
| `Mod+Z`, `Mod+Y` | Undo, redo |
| `Mod+Alt+1…6`, `Mod+Alt+0` | Heading, paragraph |
| `Mod+Shift+7`, `8`, `9` | Numbered, bulleted, to-do list |
| `Mod+]`, `Mod+[` | Indent, outdent |
| `Mod+Shift+L`, `E`, `R`, `J` | Align left, center, right, justify |
| `Alt+F10` | Focus the toolbar |

## Autosave

`save` runs after typing pauses, and once more when the editor is destroyed. The status bar shows its state.

```ts
new LunoEditor('#editor', {
  autosave: {
    delay: 2000,
    save: async (html) => {
      const response = await fetch('/api/draft', { method: 'PUT', body: html });
      if (!response.ok) throw new Error(response.statusText);
    },
  },
  onError: (error) => alert(error.message),
});
```

## Events

```ts
import { LunoEditor } from 'luno-editor';

const editor = new LunoEditor('#editor');

const off = editor.on('change', (e) => console.log(e.getStats().words));
off(); // stop listening
```

The events are `change`, `update`, `focus`, `blur` and `destroy`.

## Themes

Import a theme's CSS and name it.

```ts
import { LunoEditor } from 'luno-editor';
import 'luno-editor/style.css';
import 'luno-editor-theme/midnight.css'; // or 'luno-editor-theme/all.css'

const editor = new LunoEditor('#editor', { theme: 'midnight' });
editor.setTheme('aurora'); // needs aurora.css too
```

The themes are `aurora`, `midnight`, `paper`, `nord`, `forest`, `sakura`, `brutalist`, `glass`, `terminal` and `contrast`. See them on the [home page](./index.html#themes).

## Custom styles

Themes are CSS variables. Override the ones you care about:

```css
.luno {
  --luno-accent: #0d9488;
  --luno-radius: 4px;
  --luno-content-font: Georgia, serif;
  --luno-min-height: 400px;
}
```

| Group | Variables, after `--luno-` |
| --- | --- |
| Surfaces | `bg` `fg` `muted` `border` `toolbar-bg` `toolbar-fg` `popover-bg` |
| Interaction | `accent` `accent-fg` `hover-bg` `active-bg` `active-fg` |
| Shape | `radius` `button-radius` `shadow` `min-height` |
| Type | `font` `content-font` `mono-font` |
| Content | `link` `code-bg` `quote-border` `table-border` `table-header-bg` `match-bg` `match-current-bg` |

## Plugins

A plugin adds commands, toolbar items and ProseMirror plugins.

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
    insertDate: (editor) => button(editor, { label: 'Date', run: () => editor.execute('insertDate') }),
  },
};

new LunoEditor('#editor', {
  plugins: [insertDate],
  toolbar: [...DEFAULT_TOOLBAR, 'insertDate'],
});
```

The **Date** button at the end of this toolbar is that plugin:

<div class="example" data-example="plugin"></div>

## React

```bash
npm install luno-editor-react luno-editor react react-dom
```

```tsx
import 'luno-editor/style.css';
import { LunoEditor } from 'luno-editor-react';
import { useState } from 'react';

export function Editor() {
  const [html, setHtml] = useState('<p>Hello, Luno!</p>');
  return <LunoEditor value={html} onChange={setHtml} />;
}
```

`value`, `readOnly` and `theme` are reactive. Other options are read when the editor is created, so change the `key` to apply new ones. `useLunoEditor()` gives you state for your own controls. Works with React 18 and 19. [Full guide](https://github.com/lunoeditor/luno-editor-react#readme)

## Vue

```bash
npm install luno-editor-vue luno-editor vue
```

```vue
<script setup lang="ts">
import 'luno-editor/style.css';
import { LunoEditor } from 'luno-editor-vue';
import { ref } from 'vue';

const html = ref('<p>Hello, Luno!</p>');
</script>

<template>
  <LunoEditor v-model="html" />
</template>
```

`v-model`, `read-only` and `theme` are reactive. Listen to `@change` and `@ready`, or use `useLunoEditor()`. Requires Vue 3.4 or newer. [Full guide](https://github.com/lunoeditor/luno-editor-vue#readme)

## Svelte

```bash
npm install luno-editor-svelte luno-editor svelte
```

```svelte
<script lang="ts">
  import 'luno-editor/style.css';
  import { LunoEditor } from 'luno-editor-svelte';

  let html = $state('<p>Hello, Luno!</p>');
</script>

<LunoEditor bind:value={html} />
```

`value`, `readOnly` and `theme` are reactive. Use `onchange`, `onready` or `createLunoEditor()`. Requires Svelte 5.20 or newer. [Full guide](https://github.com/lunoeditor/luno-editor-svelte#readme)

## Solid

```bash
npm install luno-editor-solid luno-editor solid-js @solidjs/web
```

```tsx
import 'luno-editor/style.css';
import { LunoEditor } from 'luno-editor-solid';
import { createSignal } from 'solid-js';

export function Editor() {
  const [html, setHtml] = createSignal('<p>Hello, Luno!</p>');
  return <LunoEditor value={html()} onChange={(next) => setHtml(next)} />;
}
```

Requires Solid 2. [Full guide](https://github.com/lunoeditor/luno-editor-solid#readme)

## Security

Incoming HTML is parsed in an inert document and rebuilt from the editor's schema, so unknown elements and event handlers are dropped. Link and image addresses, CSS values and video embeds are checked against allow lists.

The editor runs in the browser, where a user can bypass it. **Always sanitize HTML again on your server** before showing it to other people.

Found a vulnerability? [Report it privately](https://github.com/lunoeditor/luno-editor/security/advisories/new).

## Not included yet

Real-time collaboration, comments, track changes, revision history, PDF and Word export, spell checking beyond the browser's own, math formulas and AI assistance. [Contributions are welcome](https://github.com/lunoeditor/luno-editor/blob/main/CONTRIBUTING.md).
