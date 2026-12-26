import { dropCursor } from 'prosemirror-dropcursor';
import { gapCursor } from 'prosemirror-gapcursor';
import { history } from 'prosemirror-history';
import { type Command, EditorState, Plugin, Selection, TextSelection, type Transaction } from 'prosemirror-state';
import { columnResizing, tableEditing } from 'prosemirror-tables';
import { EditorView } from 'prosemirror-view';
import { commands as coreCommands, isActive } from './commands';
import { createTranslator, type Language, type MessageKey, type Translator } from './i18n';
import { buildInputRules } from './inputrules';
import { buildKeymaps } from './keymap';
import { docToMarkdown, markdownToHTML, type MarkdownOptions } from './markdown';
import { nodeViews } from './nodeviews';
import { cleanPastedHTML } from './paste';
import { placeholderPlugin } from './plugins/placeholder';
import { searchPlugin } from './plugins/search';
import { suggestionPlugin, type SuggestionItem } from './plugins/suggestion';
import { schema } from './schema';
import { formatHTML, parseHTML, serializeHTML } from './serialize';
import { Balloon } from './ui/balloon';
import { h, Popover } from './ui/dom';
import { FindPanel } from './ui/find-panel';
import { linkPanel } from './ui/forms';
import { DEFAULT_TOOLBAR, toolbarItems, type ToolbarItem } from './ui/items';
import { createToolbar } from './ui/toolbar';

export interface MentionItem {
  id: string;
  label: string;
}

export interface LunoPlugin {
  name: string;
  commands?: Record<string, (...args: any[]) => Command>;
  toolbarItems?: Record<string, ToolbarItem>;
  prosemirrorPlugins?: (editor: LunoEditor) => Plugin[];
}

export interface LunoOptions {
  /** Initial HTML. Defaults to the content of the target element, or the value of a `<textarea>`. */
  data?: string;
  /** classic: toolbar on top; inline: toolbar while focused; balloon: toolbar on selection. */
  type?: 'classic' | 'inline' | 'balloon';
  toolbar?: string[] | false;
  language?: Language;
  placeholder?: string;
  readOnly?: boolean;
  theme?: string;
  slashCommands?: boolean;
  statusBar?: boolean;
  mention?: { feed(query: string): MentionItem[] | Promise<MentionItem[]> };
  /** Stores an image and returns its address. Without it images are embedded as data URLs. */
  upload?: (file: File) => Promise<string>;
  /** Bytes. */
  maxUploadSize?: number;
  autosave?: { delay?: number; save(html: string): void | Promise<void> };
  plugins?: LunoPlugin[];
  onChange?: (html: string, editor: LunoEditor) => void;
  onReady?: (editor: LunoEditor) => void;
  onError?: (error: Error) => void;
}

export type LunoEvent = 'change' | 'update' | 'focus' | 'blur' | 'destroy';
type Listener = (editor: LunoEditor) => void;

const readAsDataURL = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

export class LunoEditor {
  readonly element: HTMLDivElement;
  readonly view: EditorView;
  readonly options: LunoOptions & { type: 'classic' | 'inline' | 'balloon' };
  readonly t: Translator;
  readonly popover: Popover;

  private commandMap: Record<string, (...args: any[]) => Command>;
  private listeners = new Map<LunoEvent, Set<Listener>>();
  private toolbar: ReturnType<typeof createToolbar> | null = null;
  private balloon: Balloon;
  private findPanel: FindPanel;
  private source: HTMLTextAreaElement;
  private sourceBaseline = '';
  private counter: HTMLElement;
  private saveState: HTMLElement;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private savePending = false;
  private readOnly: boolean;
  private focused = false;
  private destroyed = false;
  /** The `<textarea>` the editor stands in for, when created on one. */
  private field: HTMLTextAreaElement | null = null;
  private releaseField = () => {};

  constructor(target: HTMLElement | string, options: LunoOptions = {}) {
    const host = typeof target === 'string' ? document.querySelector<HTMLElement>(target) : target;
    if (!host) throw new Error(`LunoEditor: no element matches "${target}"`);

    this.options = { ...options, type: options.type ?? 'classic' };
    const field = host instanceof HTMLTextAreaElement ? host : null;
    this.field = field;
    this.readOnly = options.readOnly ?? !!(field?.readOnly || field?.disabled);
    this.t = createTranslator(options.language ?? 'en');
    const plugins = options.plugins ?? [];
    this.commandMap = Object.assign({}, coreCommands, ...plugins.map((p) => p.commands));

    const data = options.data ?? (field ? field.value : host.innerHTML);
    if (!field) host.replaceChildren();

    this.element = h('div', {
      class: `luno luno-type-${this.options.type}`,
      lang: options.language ?? 'en',
      'data-luno-theme': options.theme,
    });
    this.popover = new Popover(this.element);
    this.source = h('textarea', { class: 'luno-source', spellcheck: 'false', 'aria-label': this.t('source'), hidden: true });
    this.counter = h('span', { class: 'luno-wordcount' });
    this.saveState = h('span', { class: 'luno-save-state', 'aria-live': 'polite' });
    const body = h('div', { class: 'luno-body' });
    // A textarea cannot hold elements, so the editor goes next to it. Staying outside a wrapping
    // label keeps clicks in the editor from being forwarded to the hidden field.
    if (field) (field.closest('label') ?? field).after(this.element);
    else host.appendChild(this.element);

    this.view = new EditorView(body, {
      state: EditorState.create({ doc: parseHTML(data, schema), plugins: this.createPlugins(plugins) }),
      nodeViews,
      editable: () => !this.readOnly,
      attributes: {
        class: 'luno-content',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': this.t('editor'),
      },
      dispatchTransaction: (transaction) => this.dispatch(transaction),
      transformPastedHTML: cleanPastedHTML,
      handlePaste: (_view, event) => this.takeFiles(event.clipboardData) || this.linkSelection(event.clipboardData),
      handleDrop: (view, event) => {
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (!at || !this.hasImages(event.dataTransfer)) return false;
        event.preventDefault();
        view.dispatch(view.state.tr.setSelection(Selection.near(view.state.doc.resolve(at.pos))));
        return this.takeFiles(event.dataTransfer);
      },
      handleClick: (view, pos, event) => {
        if (!event.ctrlKey && !event.metaKey) return false;
        const href = view.state.doc.resolve(pos).marks().find((m) => m.type.name === 'link')?.attrs.href;
        if (href) window.open(href, '_blank', 'noopener,noreferrer');
        return !!href;
      },
    });

    this.balloon = new Balloon(this);
    this.findPanel = new FindPanel(this);

    if (this.options.type !== 'balloon' && options.toolbar !== false) {
      const registry = Object.assign({}, toolbarItems, ...plugins.map((p) => p.toolbarItems));
      this.toolbar = createToolbar(this, options.toolbar ?? DEFAULT_TOOLBAR, registry);
      this.element.append(this.toolbar.element);
    }
    this.element.append(this.findPanel.element, body, this.source);
    if (options.statusBar ?? this.options.type === 'classic') {
      this.element.append(h('div', { class: 'luno-statusbar' }, this.saveState, this.counter));
    }

    this.bindEvents();
    if (field) this.bindField(field);
    this.refresh();
    options.onReady?.(this);
  }

  // ---- content -------------------------------------------------------------

  getData(): string {
    // While the source is being edited, it is the newest version of the content.
    if (this.isSourceMode && this.source.value !== this.sourceBaseline) {
      return serializeHTML(parseHTML(this.source.value, schema));
    }
    return serializeHTML(this.view.state.doc);
  }

  /** Replaces the whole content. With `silent`, no change event is fired. */
  setData(html: string, { silent = false }: { silent?: boolean } = {}) {
    const { state } = this.view;
    const doc = parseHTML(html, schema);
    // Setting the same content again must not add an undo step.
    if (!doc.eq(state.doc)) {
      this.view.dispatch(state.tr.replaceWith(0, state.doc.content.size, doc.content).setMeta('luno-silent', silent));
    }
    if (this.isSourceMode) this.fillSource();
  }

  getMarkdown(options?: MarkdownOptions): string {
    return docToMarkdown(this.isSourceMode ? parseHTML(this.getData(), schema) : this.view.state.doc, options);
  }

  setMarkdown(markdown: string) {
    this.setData(markdownToHTML(markdown));
  }

  getText(): string {
    const { doc } = this.view.state;
    return doc.textBetween(0, doc.content.size, '\n');
  }

  getStats(): { words: number; characters: number } {
    const text = this.getText();
    return {
      words: text.match(/[\p{L}\p{M}\p{N}]+(?:['’.\-][\p{L}\p{M}\p{N}]+)*/gu)?.length ?? 0,
      characters: [...text.normalize('NFC').replace(/\n/g, '')].length,
    };
  }

  // ---- commands ------------------------------------------------------------

  get isReadOnly() {
    return this.readOnly;
  }

  get isSourceMode() {
    return !this.source.hidden;
  }

  /** Whether editing commands may run right now. */
  get isEditable() {
    return !this.readOnly && !this.isSourceMode;
  }

  private command(name: string, args: unknown[]): Command {
    const factory = this.commandMap[name];
    if (!factory) throw new Error(`Unknown command "${name}"`);
    return factory(...args);
  }

  execute(name: string, ...args: unknown[]): boolean {
    if (!this.isEditable) return false;
    return this.command(name, args)(this.view.state, this.view.dispatch, this.view);
  }

  can(name: string, ...args: unknown[]): boolean {
    return this.isEditable && this.command(name, args)(this.view.state, undefined, this.view);
  }

  isActive(name: string, value?: unknown): boolean {
    return isActive(this.view.state, name, value);
  }

  // ---- view state ----------------------------------------------------------

  focus() {
    if (this.isSourceMode) this.source.focus();
    else this.view.focus();
  }

  setReadOnly(value: boolean) {
    this.readOnly = value;
    this.source.readOnly = value;
    this.popover.close();
    this.view.setProps({});
    this.refresh();
  }

  setTheme(name: string | null) {
    if (name) this.element.setAttribute('data-luno-theme', name);
    else this.element.removeAttribute('data-luno-theme');
  }

  private fillSource() {
    this.source.value = formatHTML(serializeHTML(this.view.state.doc));
    this.sourceBaseline = this.source.value;
  }

  toggleSource() {
    this.popover.close();
    if (this.isSourceMode) {
      const edited = this.source.value;
      const changed = edited !== this.sourceBaseline && !this.readOnly;
      this.source.hidden = true;
      this.element.classList.remove('luno-source-mode');
      // Already reported through change events while typing.
      if (changed) this.setData(edited, { silent: true });
      else this.refresh();
    } else {
      this.balloon.hide();
      this.fillSource();
      this.source.readOnly = this.readOnly;
      this.source.hidden = false;
      this.element.classList.add('luno-source-mode');
      this.refresh();
    }
    this.focus();
  }

  toggleFullscreen(force?: boolean) {
    const on = this.element.classList.toggle('luno-fullscreen', force);
    document.documentElement.classList.toggle('luno-scroll-lock', on);
    this.refresh();
  }

  toggleShowBlocks() {
    this.element.classList.toggle('luno-show-blocks');
    this.refresh();
  }

  openFind() {
    if (!this.isSourceMode) this.findPanel.open();
  }

  openLinkDialog() {
    if (!this.isEditable) return;
    const anchor =
      this.toolbar?.element.querySelector<HTMLElement>('[data-item="link"]') ??
      (window.getSelection()?.anchorNode?.parentElement || this.element);
    this.popover.open(anchor, linkPanel(this), this.t('link'));
  }

  async insertImageFile(file: File): Promise<boolean> {
    if (!this.isEditable || !file.type.startsWith('image/')) return false;
    if (file.size > (this.options.maxUploadSize ?? 10 * 1024 * 1024)) {
      this.report('fileTooLarge');
      return false;
    }
    try {
      const src = await (this.options.upload ?? readAsDataURL)(file);
      if (this.destroyed) return false;
      return this.execute('image', { src, alt: file.name.replace(/\.[^.]+$/, '') });
    } catch (error) {
      this.report('uploadFailed', error);
      return false;
    }
  }

  // ---- events and lifecycle ------------------------------------------------

  on(event: LunoEvent, listener: Listener): () => void {
    const set = this.listeners.get(event) ?? new Set();
    this.listeners.set(event, set.add(listener));
    return () => set.delete(listener);
  }

  destroy() {
    if (this.destroyed) return;
    void this.flushAutosave();
    this.destroyed = true;
    if (this.element.classList.contains('luno-fullscreen')) {
      document.documentElement.classList.remove('luno-scroll-lock');
    }
    this.popover.close();
    this.releaseSelectionGuard();
    this.releaseField();
    this.view.destroy();
    this.element.remove();
    this.emit('destroy');
    this.listeners.clear();
  }

  private emit(event: LunoEvent) {
    this.listeners.get(event)?.forEach((listener) => listener(this));
  }

  private report(key: MessageKey, cause?: unknown) {
    const error = new Error(this.t(key), { cause });
    if (this.options.onError) this.options.onError(error);
    else console.error(error);
  }

  private hasImages(data: DataTransfer | null) {
    return Array.from(data?.files ?? []).some((f) => f.type.startsWith('image/'));
  }

  /** Inserts pasted or dropped image files; returns false to let ProseMirror handle the rest. */
  private takeFiles(data: DataTransfer | null): boolean {
    // Copying from a web page yields both HTML and a file; the HTML is better.
    if (!this.isEditable || !this.hasImages(data) || data!.getData('text/html')) return false;
    for (const file of Array.from(data!.files)) void this.insertImageFile(file);
    return true;
  }

  /** A web or mail address pasted over selected text links it, instead of replacing it. */
  private linkSelection(data: DataTransfer | null): boolean {
    const text = data?.getData('text/plain').trim() ?? '';
    if (!/^(?:https?:\/\/|mailto:)\S+$/i.test(text)) return false;
    const { selection, schema } = this.view.state;
    const { $from, $to } = selection;
    // Only a run of text within one block, outside code.
    if (!(selection instanceof TextSelection) || selection.empty || !$from.sameParent($to)) return false;
    if (!$from.parent.type.allowsMarkType(schema.marks.link!) || this.isActive('code')) return false;
    return this.execute('link', text);
  }

  private dispatch(transaction: Transaction) {
    if (this.destroyed) return;
    const before = this.view.state.doc;
    this.view.updateState(this.view.state.apply(transaction));
    const changed = this.view.state.doc !== before;
    this.refresh();
    if (changed) this.syncField();
    if (changed && !transaction.getMeta('luno-silent')) this.changed();
    this.emit('update');
  }

  private changed() {
    this.emit('change');
    this.options.onChange?.(this.getData(), this);
    if (!this.options.autosave) return;
    this.savePending = true;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.flushAutosave(), this.options.autosave.delay ?? 1000);
  }

  private async flushAutosave() {
    if (!this.savePending || !this.options.autosave) return;
    this.savePending = false;
    clearTimeout(this.saveTimer);
    this.saveState.textContent = this.t('saving');
    try {
      await this.options.autosave.save(this.getData());
      this.saveState.textContent = this.t('saved');
    } catch (error) {
      this.saveState.textContent = this.t('saveFailed');
      this.report('saveFailed', error);
    }
  }

  private refresh() {
    // Plugin views can dispatch while the editor is still being built.
    if (!this.findPanel || this.destroyed) return;
    this.toolbar?.update();
    this.findPanel.update();
    if (this.isEditable) this.balloon.update();
    else this.balloon.hide();
    const { words, characters } = this.getStats();
    this.counter.textContent = `${words} ${this.t('words')} · ${characters} ${this.t('characters')}`;
  }

  /**
   * prosemirror-view leaves a `selectionchange` listener on the document after a block has
   * been selected, which keeps the destroyed editor in memory.
   */
  private releaseSelectionGuard() {
    const guard = (this.view as unknown as { input?: { hideSelectionGuard?: () => void } }).input?.hideSelectionGuard;
    if (guard) this.view.dom.ownerDocument.removeEventListener('selectionchange', guard);
  }

  private bindEvents() {
    this.element.addEventListener('focusin', () => {
      this.element.classList.add('luno-focused');
      if (!this.focused) {
        this.focused = true;
        this.emit('focus');
      }
      this.balloon.update();
    });
    this.element.addEventListener('focusout', (event) => {
      if (this.element.contains(event.relatedTarget as Node | null)) return;
      this.focused = false;
      this.element.classList.remove('luno-focused');
      this.balloon.hide();
      this.emit('blur');
    });
    this.element.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.defaultPrevented && this.element.classList.contains('luno-fullscreen')) {
        this.toggleFullscreen(false);
      }
    });
    this.source.addEventListener('input', () => {
      this.syncField();
      this.changed();
    });
  }

  /** Keeps the textarea holding the content, so forms submit it. */
  private syncField() {
    if (!this.field) return;
    this.field.value = this.getData();
    this.field.dispatchEvent(new Event('input', { bubbles: true }));
  }

  private bindField(field: HTMLTextAreaElement) {
    const display = field.style.display;
    field.style.display = 'none';

    // The field's label names the editor.
    const label = field.labels?.[0];
    if (label) {
      const name = Array.from(label.childNodes, (node) => (node === field ? '' : node.textContent)).join(' ').trim();
      if (name) this.view.dom.setAttribute('aria-label', name);
    }
    const focus = (event: Event) => {
      event.preventDefault();
      this.focus();
    };
    // A required field that is left empty cannot show the browser's message while hidden.
    field.addEventListener('invalid', focus);
    label?.addEventListener('click', focus);

    const { form } = field;
    const reset = (event: Event) => {
      // The browser restores the field after this event, so read it a moment later.
      setTimeout(() => {
        if (!event.defaultPrevented && !this.destroyed) this.setData(field.defaultValue, { silent: true });
      });
    };
    form?.addEventListener('reset', reset);

    this.releaseField = () => {
      field.style.display = display;
      field.removeEventListener('invalid', focus);
      label?.removeEventListener('click', focus);
      form?.removeEventListener('reset', reset);
    };
  }

  // ---- plugins -------------------------------------------------------------

  private slashItems(query: string): SuggestionItem[] {
    const run = (name: string, ...args: unknown[]) => () => void this.execute(name, ...args);
    const items: SuggestionItem[] = [
      { label: this.t('paragraph'), run: run('paragraph') },
      ...[1, 2, 3].map((n) => ({ label: `${this.t('heading')} ${n}`, run: run('heading', n) })),
      { label: this.t('bulletList'), run: run('bulletList') },
      { label: this.t('orderedList'), run: run('orderedList') },
      { label: this.t('todoList'), run: run('todoList') },
      { label: this.t('blockquote'), run: run('blockquote') },
      { label: this.t('codeBlock'), run: run('codeBlock') },
      { label: this.t('table'), run: run('table', 3, 3) },
      { label: this.t('horizontalRule'), run: run('horizontalRule') },
      { label: this.t('pageBreak'), run: run('pageBreak') },
    ];
    const needle = query.toLocaleLowerCase();
    return items.filter((item) => item.label.toLocaleLowerCase().replace(/\s/g, '').includes(needle));
  }

  private createPlugins(extensions: LunoPlugin[]): Plugin[] {
    const host = this.element;
    const { mention } = this.options;
    const suggestions: Plugin[] = [];
    if (this.options.slashCommands !== false) {
      suggestions.push(
        suggestionPlugin({ trigger: '/', label: this.t('blockMenu'), startOfBlock: true, host, items: (q) => this.slashItems(q) }),
      );
    }
    if (mention) {
      suggestions.push(
        suggestionPlugin({
          trigger: '@',
          label: this.t('mentionMenu'),
          host,
          items: async (query) =>
            (await mention.feed(query)).map((item) => ({
              label: item.label,
              run: () => {
                this.execute('mention', item.id, item.label);
                this.execute('insertText', ' ');
              },
            })),
        }),
      );
    }

    return [
      // Suggestion menus and plugins come first so they see keys before the keymaps.
      ...suggestions,
      ...extensions.flatMap((e) => e.prosemirrorPlugins?.(this) ?? []),
      buildInputRules(schema),
      ...buildKeymaps(schema, {
        openLink: () => this.openLinkDialog(),
        openFind: () => this.openFind(),
        focusToolbar: () => this.toolbar?.focus(),
      }),
      history(),
      dropCursor(),
      gapCursor(),
      columnResizing(),
      tableEditing(),
      searchPlugin(),
      placeholderPlugin(() => this.options.placeholder ?? ''),
    ];
  }
}
