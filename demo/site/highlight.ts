/** A small highlighter for the languages on this site. Used at build time and in the playground. */
const escapeHTML = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const SCRIPT = [
  ['comment', /\/\/[^\n]*|\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/],
  ['string', /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/],
  ['tag', /<\/?[A-Za-z][\w.-]*|\/?>/],
  ['keyword', /\b(?:import|from|export|const|let|new|function|return|if|throw|async|await|type|true|false|null)\b/],
  ['number', /\b\d+(?:\.\d+)?\b/],
] as const;

const BASH = [
  ['comment', /#[^\n]*/],
  ['keyword', /^(?:npm|pnpm|yarn|bun|npx|git|cd)\b/m],
] as const;

const CSS = [
  ['comment', /\/\*[\s\S]*?\*\//],
  ['keyword', /--[\w-]+/],
  ['string', /#[0-9a-fA-F]{3,8}\b|\b\d+(?:px|em|rem|%)/],
  ['tag', /\.[\w-]+/],
] as const;

export function highlight(code: string, language: string): string {
  const rules = language === 'bash' ? BASH : language === 'css' ? CSS : SCRIPT;
  const pattern = new RegExp(rules.map(([, rule]) => `(${rule.source})`).join('|'), 'gm');
  let out = '';
  let last = 0;
  for (const match of code.matchAll(pattern)) {
    const kind = rules[match.slice(1).findIndex((group) => group !== undefined)]![0];
    out += `${escapeHTML(code.slice(last, match.index))}<span class="tok-${kind}">${escapeHTML(match[0])}</span>`;
    last = match.index + match[0].length;
  }
  return out + escapeHTML(code.slice(last));
}

export function codeBlock(code: string, language: string): string {
  return `<div class="code"><button type="button" class="copy">Copy</button><pre tabindex="0"><code class="language-${language}">${highlight(code.replace(/\n$/, ''), language)}</code></pre></div>`;
}
