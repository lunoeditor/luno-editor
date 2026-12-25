import { LunoEditor, type LunoOptions } from '../src';
import '../src/styles/luno.css';

const PIXEL =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='200'%3E%3Crect width='400' height='200' fill='%23456'/%3E%3C/svg%3E";

declare global {
  interface Window {
    editor: LunoEditor;
    PIXEL: string;
    make(options?: LunoOptions): void;
  }
}

window.PIXEL = PIXEL;
window.make = (options = {}) => {
  window.editor?.destroy();
  window.editor = new LunoEditor('#host', {
    data: '<p>Hello world</p>',
    mention: { feed: (q) => ['Maya', 'Noah'].filter((n) => n.toLowerCase().startsWith(q.toLowerCase())).map((label) => ({ id: label, label })) },
    ...options,
  });
};
window.make();
