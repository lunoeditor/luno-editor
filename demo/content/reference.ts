/**
 * The API reference, as data. The records are typed against the library, so the
 * type check fails when something public is added without being documented.
 */
import type { CommandName, LunoEditor, LunoEvent, LunoOptions } from '../../src';

export interface Member {
  signature: string;
  text: string;
}

export const options: Record<keyof LunoOptions, { type: string; initial: string; text: string }> = {
  data: { type: 'string', initial: "the element's content, or a textarea's value", text: 'Initial HTML.' },
  type: { type: "'classic' | 'inline' | 'balloon'", initial: "'classic'", text: 'Layout: toolbar on top, toolbar while focused, or toolbar on selection.' },
  toolbar: { type: 'string[] | false', initial: 'DEFAULT_TOOLBAR', text: "Toolbar item names, with `'|'` as a separator. `false` hides the toolbar." },
  language: { type: "'en' | 'vi'", initial: "'en'", text: 'Language of the interface.' },
  placeholder: { type: 'string', initial: '—', text: 'Shown while the document is empty.' },
  readOnly: { type: 'boolean', initial: 'false', text: 'Disables editing. Change it later with `setReadOnly()`.' },
  theme: { type: 'string', initial: '—', text: "Theme name from `luno-editor-theme`. Import the theme's CSS as well." },
  slashCommands: { type: 'boolean', initial: 'true', text: 'The `/` menu on an empty line.' },
  statusBar: { type: 'boolean', initial: "true for 'classic'", text: 'Word count, character count and autosave state.' },
  mention: { type: '{ feed(query) }', initial: '—', text: 'Enables `@` mentions. `feed` returns `{ id, label }` items, or a promise of them.' },
  upload: { type: '(file: File) => Promise<string>', initial: 'data URL', text: 'Stores an image and returns its address.' },
  maxUploadSize: { type: 'number', initial: '10 MB', text: 'Largest image file accepted, in bytes.' },
  autosave: { type: '{ save(html), delay? }', initial: '—', text: 'Saves after typing pauses. `delay` is in milliseconds (1000).' },
  plugins: { type: 'LunoPlugin[]', initial: '[]', text: 'Adds commands, toolbar items and ProseMirror plugins.' },
  onChange: { type: '(html, editor) => void', initial: '—', text: 'Called after each change to the content.' },
  onReady: { type: '(editor) => void', initial: '—', text: 'Called once the editor is built.' },
  onError: { type: '(error: Error) => void', initial: 'console.error', text: 'Called when an upload or a save fails.' },
};

type Method = Exclude<keyof LunoEditor, 'element' | 'view' | 'options' | 't' | 'popover' | 'isReadOnly' | 'isSourceMode' | 'isEditable'>;
type Property = Exclude<keyof LunoEditor, Method>;

export const methodGroups: [string, Method[]][] = [
  ['Content', ['getData', 'setData', 'getMarkdown', 'setMarkdown', 'getText', 'getStats']],
  ['Commands', ['execute', 'can', 'isActive']],
  ['View', ['focus', 'setReadOnly', 'setTheme', 'toggleSource', 'toggleFullscreen', 'toggleShowBlocks', 'openFind', 'openLinkDialog']],
  ['Files', ['insertImageFile']],
  ['Lifecycle', ['on', 'destroy']],
];

export const methods: Record<Method, Member> = {
  getData: { signature: 'getData(): string', text: 'The content as HTML. An empty document gives an empty string.' },
  setData: { signature: 'setData(html: string, options?: { silent?: boolean }): void', text: 'Replaces the content. With `silent`, no change event fires.' },
  getMarkdown: { signature: 'getMarkdown(options?: { html?: boolean }): string', text: 'The content as Markdown. Underline, colors and fonts are written as HTML tags; `{ html: false }` drops them.' },
  setMarkdown: { signature: 'setMarkdown(markdown: string): void', text: 'Replaces the content from Markdown.' },
  getText: { signature: 'getText(): string', text: 'Plain text, one line per block.' },
  getStats: { signature: 'getStats(): { words: number; characters: number }', text: 'Word and character counts.' },
  execute: { signature: 'execute(name: string, ...args: unknown[]): boolean', text: 'Runs a command. Returns `false` when it does not apply or the editor is not editable.' },
  can: { signature: 'can(name: string, ...args: unknown[]): boolean', text: 'Whether a command would apply right now, without running it.' },
  isActive: { signature: 'isActive(name: string, value?: unknown): boolean', text: "Whether a format applies at the cursor, such as `isActive('heading', 2)`." },
  focus: { signature: 'focus(): void', text: 'Focuses the text, or the source view when it is open.' },
  setReadOnly: { signature: 'setReadOnly(value: boolean): void', text: 'Turns editing off or on.' },
  setTheme: { signature: 'setTheme(name: string | null): void', text: "Switches theme. The theme's CSS must be loaded." },
  toggleSource: { signature: 'toggleSource(): void', text: 'Shows or hides the HTML source view.' },
  toggleFullscreen: { signature: 'toggleFullscreen(force?: boolean): void', text: 'Enters or leaves full screen.' },
  toggleShowBlocks: { signature: 'toggleShowBlocks(): void', text: 'Outlines every block.' },
  openFind: { signature: 'openFind(): void', text: 'Opens find and replace.' },
  openLinkDialog: { signature: 'openLinkDialog(): void', text: 'Opens the link dialog for the selection.' },
  insertImageFile: { signature: 'insertImageFile(file: File): Promise<boolean>', text: 'Uploads an image with the `upload` option and inserts it.' },
  on: { signature: 'on(event: LunoEvent, listener: (editor) => void): () => void', text: 'Listens to an event. The returned function stops listening.' },
  destroy: { signature: 'destroy(): void', text: 'Saves pending changes, removes the editor and releases its listeners.' },
};

export const properties: Record<Property, Member> = {
  element: { signature: 'element: HTMLDivElement', text: 'The root element of the editor.' },
  view: { signature: 'view: EditorView', text: 'The ProseMirror view, for anything this API does not cover.' },
  options: { signature: 'options: LunoOptions', text: 'The options the editor was created with.' },
  t: { signature: 't: (key) => string', text: 'Translates an interface string into the current language.' },
  popover: { signature: 'popover: Popover', text: 'The floating panel, for custom toolbar items: `toggle(anchor, () => element)` and `close()`.' },
  isReadOnly: { signature: 'isReadOnly: boolean', text: 'Set by `readOnly` and `setReadOnly()`.' },
  isSourceMode: { signature: 'isSourceMode: boolean', text: 'Whether the HTML source view is showing.' },
  isEditable: { signature: 'isEditable: boolean', text: 'Not read-only and not in the source view.' },
};

export const events: Record<LunoEvent, string> = {
  change: 'The content changed.',
  update: 'Anything changed, including the selection. Use it to refresh your own controls.',
  focus: 'Focus moved into the editor.',
  blur: 'Focus left the editor.',
  destroy: 'The editor was destroyed.',
};

export const commandGroups: [string, CommandName[]][] = [
  ['History and selection', ['undo', 'redo', 'selectAll']],
  ['Text', ['bold', 'italic', 'underline', 'strike', 'code', 'subscript', 'superscript', 'textColor', 'highlight', 'fontSize', 'fontFamily', 'removeFormat']],
  ['Blocks', ['paragraph', 'heading', 'blockquote', 'codeBlock', 'align', 'indent', 'outdent', 'horizontalRule', 'pageBreak']],
  ['Lists', ['bulletList', 'orderedList', 'todoList']],
  ['Links and inline', ['link', 'unlink', 'bookmark', 'mention', 'insertText']],
  ['Images and video', ['image', 'updateImage', 'media']],
  ['Tables', ['table', 'addRowBefore', 'addRowAfter', 'deleteRow', 'addColumnBefore', 'addColumnAfter', 'deleteColumn', 'mergeCells', 'splitCell', 'toggleHeaderRow', 'toggleHeaderColumn', 'cellBackground', 'deleteTable']],
];

/** `run` is what the "Try" button passes; commands without it need a table or an image selected. */
export const commands: Record<CommandName, { args: string; text: string; run?: unknown[] }> = {
  undo: { args: '', text: 'Undoes the last change.', run: [] },
  redo: { args: '', text: 'Redoes it.', run: [] },
  selectAll: { args: '', text: 'Selects the whole document.', run: [] },
  bold: { args: '', text: 'Toggles bold.', run: [] },
  italic: { args: '', text: 'Toggles italic.', run: [] },
  underline: { args: '', text: 'Toggles underline.', run: [] },
  strike: { args: '', text: 'Toggles strikethrough.', run: [] },
  code: { args: '', text: 'Toggles inline code.', run: [] },
  subscript: { args: '', text: 'Toggles subscript.', run: [] },
  superscript: { args: '', text: 'Toggles superscript.', run: [] },
  textColor: { args: 'color: string | null', text: 'Sets or removes the text color.', run: ['#e53935'] },
  highlight: { args: 'color: string | null', text: 'Sets or removes the background color.', run: ['#fff59d'] },
  fontSize: { args: 'size: string | null', text: 'Sets or removes the font size.', run: ['24px'] },
  fontFamily: { args: 'family: string | null', text: 'Sets or removes the font family.', run: ['Georgia, serif'] },
  removeFormat: { args: '', text: 'Removes formatting, keeping links.', run: [] },
  paragraph: { args: '', text: 'Turns the blocks into paragraphs.', run: [] },
  heading: { args: 'level: 1-6', text: 'Turns the blocks into headings.', run: [2] },
  blockquote: { args: '', text: 'Toggles a block quote.', run: [] },
  codeBlock: { args: 'language?: string', text: 'Toggles a code block.', run: ['js'] },
  align: { args: "'left' | 'center' | 'right' | 'justify'", text: 'Aligns text, or the selected image.', run: ['center'] },
  indent: { args: '', text: 'Indents a block or list item.', run: [] },
  outdent: { args: '', text: 'Outdents it.', run: [] },
  horizontalRule: { args: '', text: 'Inserts a horizontal rule.', run: [] },
  pageBreak: { args: '', text: 'Inserts a page break for printing.', run: [] },
  bulletList: { args: '', text: 'Toggles a bulleted list.', run: [] },
  orderedList: { args: '', text: 'Toggles a numbered list.', run: [] },
  todoList: { args: '', text: 'Toggles a to-do list.', run: [] },
  link: { args: "href: string, target?: '_blank'", text: 'Links the selection. Unsafe addresses are refused.', run: ['https://example.com'] },
  unlink: { args: '', text: 'Removes the link.', run: [] },
  bookmark: { args: 'id: string', text: 'Inserts an anchor to link to.', run: ['section'] },
  mention: { args: 'id: string, label: string', text: 'Inserts a mention.', run: ['maya', 'Maya'] },
  insertText: { args: 'text: string', text: 'Inserts plain text.', run: ['Luno '] },
  image: { args: '{ src, alt?, width?, align?, href? }', text: 'Inserts an image.', run: [{ src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='120'%3E%3Crect width='320' height='120' rx='12' fill='%234f46e5'/%3E%3Ccircle cx='250' cy='45' r='24' fill='%23fde68a'/%3E%3C/svg%3E", alt: 'Night sky' }] },
  updateImage: { args: '{ alt?, width?, align?, href?, src? }', text: 'Changes the selected image.' },
  media: { args: 'url: string', text: 'Embeds a YouTube or Vimeo video.', run: ['https://youtu.be/dQw4w9WgXcQ'] },
  table: { args: 'rows = 3, cols = 3, header = true', text: 'Inserts a table.', run: [3, 3] },
  addRowBefore: { args: '', text: 'Adds a row above.', run: [] },
  addRowAfter: { args: '', text: 'Adds a row below.', run: [] },
  deleteRow: { args: '', text: 'Deletes the row.', run: [] },
  addColumnBefore: { args: '', text: 'Adds a column to the left.', run: [] },
  addColumnAfter: { args: '', text: 'Adds a column to the right.', run: [] },
  deleteColumn: { args: '', text: 'Deletes the column.', run: [] },
  mergeCells: { args: '', text: 'Merges the selected cells.' },
  splitCell: { args: '', text: 'Splits a merged cell.' },
  toggleHeaderRow: { args: '', text: 'Toggles the header row.', run: [] },
  toggleHeaderColumn: { args: '', text: 'Toggles the header column.', run: [] },
  cellBackground: { args: 'color: string | null', text: 'Colors the selected cells.', run: ['#e0e7ff'] },
  deleteTable: { args: '', text: 'Deletes the table.', run: [] },
};

/** In the order of the default toolbar. A unit test keeps it equal to the library's items. */
export const toolbarItems: [string, string][] = [
  ['undo', 'Undo'], ['redo', 'Redo'], ['heading', 'Paragraph style menu'], ['fontFamily', 'Font menu'], ['fontSize', 'Size menu'],
  ['bold', 'Bold'], ['italic', 'Italic'], ['underline', 'Underline'], ['strike', 'Strikethrough'], ['code', 'Inline code'],
  ['subscript', 'Subscript'], ['superscript', 'Superscript'], ['textColor', 'Text color picker'], ['highlight', 'Background color picker'],
  ['removeFormat', 'Remove formatting'], ['alignLeft', 'Align left'], ['alignCenter', 'Align center'], ['alignRight', 'Align right'],
  ['alignJustify', 'Justify'], ['bulletList', 'Bulleted list'], ['orderedList', 'Numbered list'], ['todoList', 'To-do list'],
  ['outdent', 'Decrease indent'], ['indent', 'Increase indent'], ['link', 'Link dialog'], ['image', 'Image dialog'], ['media', 'Video dialog'],
  ['table', 'Table size picker'], ['blockquote', 'Block quote'], ['codeBlock', 'Code block'], ['horizontalRule', 'Horizontal rule'],
  ['pageBreak', 'Page break'], ['bookmark', 'Bookmark dialog'], ['specialChars', 'Special characters'], ['emoji', 'Emoji picker'],
  ['find', 'Find and replace'], ['source', 'HTML source view'], ['showBlocks', 'Show blocks'], ['fullscreen', 'Full screen'],
];

export const functions: [string, Member[]][] = [
  [
    'Convert without an editor',
    [
      { signature: 'parseHTML(html: string, schema: Schema): Node', text: 'Parses HTML into a document. Scripts and event handlers never run.' },
      { signature: 'serializeHTML(doc: Node): string', text: 'The HTML of a document.' },
      { signature: 'docToMarkdown(doc: Node, options?: { html?: boolean }): string', text: 'The Markdown of a document.' },
      { signature: 'markdownToHTML(markdown: string): string', text: 'HTML from Markdown. Raw HTML stays text, except the formatting tags `docToMarkdown` writes.' },
      { signature: 'formatHTML(html: string): string', text: 'Indents block elements for reading.' },
    ],
  ],
  [
    'Building blocks',
    [
      { signature: 'commands', text: 'Every built-in command factory, by name.' },
      { signature: 'isActive(state: EditorState, name: string, value?: unknown): boolean', text: 'The check behind `editor.isActive()`.' },
      { signature: 'schema', text: 'The ProseMirror schema of a Luno document.' },
      { signature: 'button(editor, { label, icon?, run, active?, enabled?, always? }): ToolbarControl', text: 'A toolbar button for a plugin.' },
      { signature: 'DEFAULT_TOOLBAR: string[]', text: 'The default toolbar, to extend or filter.' },
    ],
  ],
];
