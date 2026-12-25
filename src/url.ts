// Every URL and CSS value that enters a document goes through this file.

const LINK_SCHEMES = ['http', 'https', 'mailto', 'tel', 'ftp'];

function normalize(raw: string | null | undefined): string {
  // Browsers ignore control characters inside a scheme, so drop them before checking it.
  return (raw ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '').trim();
}

function schemeOf(url: string): string | undefined {
  return url.replace(/\s/g, '').match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
}

export function sanitizeUrl(raw: string | null | undefined): string | null {
  const url = normalize(raw);
  if (!url) return null;
  const scheme = schemeOf(url);
  return !scheme || LINK_SCHEMES.includes(scheme) ? url : null;
}

export function sanitizeImageSrc(raw: string | null | undefined): string | null {
  const url = normalize(raw);
  if (!url) return null;
  if (/^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i.test(url)) return url;
  const scheme = schemeOf(url);
  return !scheme || ['http', 'https', 'blob'].includes(scheme) ? url : null;
}

/** Accepts plain values such as colors, sizes and font lists; rejects anything that could add declarations. */
export function safeCss(value: string | null | undefined): string | null {
  const v = (value ?? '').trim();
  if (!v || /url\(|expression/i.test(v)) return null;
  return /^[\p{L}\p{N}\s#(),.%'"_-]+$/u.test(v) ? v : null;
}

export interface MediaInfo {
  provider: 'YouTube' | 'Vimeo';
  embed: string;
}

/** Only known providers can be embedded; the iframe address is always built here. */
export function parseMediaUrl(raw: string | null | undefined): MediaInfo | null {
  let url: URL;
  try {
    url = new URL(normalize(raw));
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www|m)\./, '');

  let youtube: string | null | undefined;
  if (host === 'youtu.be') youtube = url.pathname.slice(1);
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    youtube = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
  }
  if (youtube && /^[\w-]{6,20}$/.test(youtube)) {
    return { provider: 'YouTube', embed: `https://www.youtube-nocookie.com/embed/${youtube}` };
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = url.pathname.match(/(\d{6,})/)?.[1];
    if (id) return { provider: 'Vimeo', embed: `https://player.vimeo.com/video/${id}` };
  }
  return null;
}
