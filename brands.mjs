// Brand logos from Simple Icons (CC0). Logos remain trademarks of their owners;
// they are shown only to identify the company or product being discussed.
import * as si from 'simple-icons';

// Same rules Simple Icons uses to build slugs from titles.
const slugify = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/\+/g, 'plus').replace(/\./g, 'dot').replace(/&/g, 'and').replace(/đ/g, 'd').replace(/ħ/g, 'h')
  .replace(/ı/g, 'i').replace(/ĸ/g, 'k').replace(/ŀ/g, 'l').replace(/ł/g, 'l').replace(/ß/g, 'ss').replace(/ŧ/g, 't')
  .replace(/[^a-z0-9]/g, '');

const index = new Map();
for (const icon of Object.values(si)) {
  if (!icon?.slug || !icon.path) continue;
  index.set(icon.slug, icon);
  const bySlugTitle = slugify(icon.title);
  if (!index.has(bySlugTitle)) index.set(bySlugTitle, icon);
}

/** Resolve a brand name or Simple Icons slug to { title, hex, path }, or undefined. */
export function resolveLogo(name) {
  if (!name || typeof name !== 'string') return undefined;
  const icon = index.get(name.trim().toLowerCase()) ?? index.get(slugify(name));
  return icon ? { title: icon.title, hex: icon.hex, path: icon.path } : undefined;
}
