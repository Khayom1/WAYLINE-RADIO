import { createHash } from 'node:crypto';

const CYRILLIC = Object.freeze({
  а:'a', б:'b', в:'v', г:'g', ғ:'gh', д:'d', е:'e', ё:'yo', ж:'zh', з:'z',
  и:'i', ӣ:'i', й:'y', к:'k', қ:'q', л:'l', м:'m', н:'n', ң:'ng', о:'o',
  п:'p', р:'r', с:'s', т:'t', у:'u', ӯ:'u', ф:'f', х:'kh', ҳ:'h', ч:'ch',
  ҷ:'j', ш:'sh', щ:'shch', ъ:'', ы:'y', э:'e', ю:'yu', я:'ya', ц:'ts', ь:''
});

export function slugify(value) {
  const original = String(value ?? '').trim();
  const transliterated = Array.from(original.toLowerCase(), character => CYRILLIC[character] ?? character).join('');
  const slug = transliterated.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 70)
    .replace(/^-|-$/g, '');
  if (slug) return slug;
  const suffix = createHash('sha256').update(original).digest('hex').slice(0, 8);
  return 'company-' + suffix;
}
