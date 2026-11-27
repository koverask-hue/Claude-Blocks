// Image resolution for blocks.
// An `image` value is either a subject ("Eiffel Tower") that we look up on Wikipedia,
// or a direct https URL on an allowed host. Anything else is dropped, so blocks never
// show broken or made-up images.

const ALLOWED_HOSTS = [/(^|\.)wikimedia\.org$/, /(^|\.)githubusercontent\.com$/, /^images\.unsplash\.com$/, /^i\.imgur\.com$/, /^images\.pexels\.com$/];

/** Origins the UI may load images from (MCP Apps CSP `resourceDomains`). */
export const IMAGE_DOMAINS = ['https://*.wikimedia.org', 'https://*.githubusercontent.com', 'https://images.unsplash.com', 'https://i.imgur.com', 'https://images.pexels.com'];

export function allowedImageUrl(u) {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && ALLOWED_HOSTS.some((re) => re.test(url.hostname));
  } catch { return false; }
}

const UA = 'claude-blocks/0.6 (open-source MCP server)';
const cache = new Map();
const MAX_CACHE = 500;

/** Resolve one image spec to { src, alt, credit?, href? } or undefined. Never throws. */
export async function resolveImage(spec, { fetchImpl = fetch } = {}) {
  if (!spec || typeof spec !== 'string') return undefined;
  const s = spec.trim();
  if (!s) return undefined;
  if (/^https?:\/\//i.test(s)) return allowedImageUrl(s) ? { src: s, alt: '' } : undefined;

  const key = s.toLowerCase().slice(0, 200);
  if (cache.has(key)) return cache.get(key);
  let out;
  try {
    const api = new URL('https://en.wikipedia.org/w/api.php');
    Object.entries({
      action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: s, gsrlimit: '3',
      prop: 'pageimages|info', piprop: 'thumbnail', pithumbsize: '960', inprop: 'url',
    }).forEach(([k, v]) => api.searchParams.set(k, v));
    const r = await fetchImpl(api, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const pages = ((await r.json())?.query?.pages ?? []).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
      const hit = pages.find((p) => p.thumbnail?.source);
      if (hit) {
        const src = new URL(hit.thumbnail.source);
        [...src.searchParams.keys()].filter((k) => k.startsWith('utm_')).forEach((k) => src.searchParams.delete(k));
        if (allowedImageUrl(src.href)) out = { src: src.href, alt: hit.title, credit: 'Wikipedia', href: hit.fullurl };
      }
    }
  } catch { /* network/timeout: no image */ }
  if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
  cache.set(key, out);
  return out;
}

/** Replace every string `image` field in a tool-args tree with its resolved object (in parallel). */
export async function resolveImagesDeep(node, opts) {
  const jobs = [];
  const walk = (v) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (k === 'image' && typeof x === 'string') jobs.push(resolveImage(x, opts).then((img) => { if (img) v.image = img; else delete v.image; }));
      else walk(x);
    }
  };
  walk(node);
  await Promise.all(jobs);
  return node;
}
