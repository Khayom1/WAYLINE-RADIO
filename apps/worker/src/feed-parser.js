import { createHash } from 'node:crypto';

const MAX_FEED_XML_BYTES = 1_500_000;

function validXml10CodePoint(codePoint) {
  return codePoint === 0x9 || codePoint === 0xA || codePoint === 0xD ||
    (codePoint >= 0x20 && codePoint <= 0xD7FF) ||
    (codePoint >= 0xE000 && codePoint <= 0xFFFD) ||
    (codePoint >= 0x10000 && codePoint <= 0x10FFFF);
}

function replaceInvalidXmlCharacters(value) {
  let output = '';
  for (const character of String(value ?? '')) {
    const codePoint = character.codePointAt(0);
    output += validXml10CodePoint(codePoint) ? character : '\uFFFD';
  }
  return output;
}

function decodeCodePoint(value, radix) {
  const codePoint = Number.parseInt(value, radix);
  if (!Number.isInteger(codePoint) || !validXml10CodePoint(codePoint)) return '\uFFFD';
  return String.fromCodePoint(codePoint);
}

function maskRange(value) {
  return value.replace(/[^\r\n]/g, ' ');
}

function findDoctypeEnd(source, start) {
  let quote = '';
  let bracketDepth = 0;
  for (let index = start + 9; index < source.length; index += 1) {
    if (source.startsWith('<!--', index)) {
      const commentEnd = source.indexOf('-->', index + 4);
      if (commentEnd < 0) return -1;
      index = commentEnd + 2;
      continue;
    }
    if (source.startsWith('<?', index)) {
      const instructionEnd = source.indexOf('?>', index + 2);
      if (instructionEnd < 0) return -1;
      index = instructionEnd + 1;
      continue;
    }
    const character = source[index];
    if (quote) {
      if (character === quote) quote = '';
      continue;
    }
    if (character === '"' || character === "'") quote = character;
    else if (character === '[') bracketDepth += 1;
    else if (character === ']') bracketDepth = Math.max(0, bracketDepth - 1);
    else if (character === '>' && bracketDepth === 0) return index + 1;
  }
  return -1;
}

// Hide comments, CDATA, processing instructions and the DTD while locating
// element boundaries. Preserve offsets so the original content can be sliced
// after matching. DTD entities are never expanded or fetched.
function maskXmlSpecialSections(source) {
  let output = '';
  let copiedThrough = 0;
  let index = 0;
  while (index < source.length) {
    let end = -1;
    if (source.startsWith('<![CDATA[', index)) {
      const close = source.indexOf(']]>', index + 9);
      if (close < 0) throw new Error('Feed contains an unterminated CDATA section.');
      end = close + 3;
    } else if (source.startsWith('<!--', index)) {
      const close = source.indexOf('-->', index + 4);
      if (close < 0) throw new Error('Feed contains an unterminated XML comment.');
      end = close + 3;
    } else if (source.startsWith('<?', index)) {
      const close = source.indexOf('?>', index + 2);
      if (close < 0) throw new Error('Feed contains an unterminated processing instruction.');
      end = close + 2;
    } else if (source.slice(index, index + 9).toUpperCase() === '<!DOCTYPE' && /\s/.test(source[index + 9] || '')) {
      end = findDoctypeEnd(source, index);
      if (end < 0) throw new Error('Feed contains an unterminated document type declaration.');
    }

    if (end > index) {
      output += source.slice(copiedThrough, index) + maskRange(source.slice(index, end));
      copiedThrough = end;
      index = end;
    } else {
      index += 1;
    }
  }
  return output + source.slice(copiedThrough);
}

function unescapeXml(value) {
  const cdata = [];
  // NUL and SOH are invalid XML 1.0 characters and are replaced before this
  // marker is introduced, so untrusted feed text cannot forge a CDATA marker.
  const marker = '\u0000WAYLINECDATA';
  const markerEnd = '\u0001';
  const protectedValue = replaceInvalidXmlCharacters(value).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, content) => {
    const index = cdata.push(content) - 1;
    return marker + index + markerEnd;
  });
  const decoded = protectedValue
    .replace(/&#(\d+);/g, (_, digits) => decodeCodePoint(digits, 10))
    .replace(/&#x([\da-f]+);/gi, (_, digits) => decodeCodePoint(digits, 16))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const markerPattern = /\u0000WAYLINECDATA(\d+)\u0001/g;
  return decoded.replace(markerPattern, (_, index) => replaceInvalidXmlCharacters(cdata[Number(index)] || '')
    .replace(/<[^>]*>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function tag(item, name, maskedItem = maskXmlSpecialSections(item)) {
  const opening = new RegExp(`<${name}(?=\\s|>)(?:\\s+(?:[^"'<>]|"[^"]*"|'[^']*')*)?>`, 'i').exec(maskedItem);
  if (!opening) return '';
  const contentStart = opening.index + opening[0].length;
  const closing = new RegExp(`</${name}\\s*>`, 'i');
  closing.lastIndex = contentStart;
  const ending = closing.exec(maskedItem);
  return ending ? unescapeXml(item.slice(contentStart, ending.index)) : '';
}

function feedLink(item, maskedItem = maskXmlSpecialSections(item)) {
  const links = [];
  const expression = /<link\b((?:[^"'<>]|"[^"]*"|'[^']*')*)\s*\/?>(?:\s*<\/link\s*>)?/gi;
  let match;
  while ((match = expression.exec(maskedItem)) && links.length < 50) {
    const attributes = match[1] || '';
    const href = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2] || '';
    const rel = attributes.match(/\brel\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase() || '';
    if (href) links.push({ href: unescapeXml(href), rel });
  }
  const selected = links.find(link => !link.rel || link.rel === 'alternate') ||
    links.find(link => !['self', 'enclosure'].includes(link.rel));
  return selected?.href || tag(item, 'link', maskedItem);
}

function collectFeedBlocks(source, limit, masked) {
  // A publisher or proxy may return a maintenance page with HTTP 200.
  // Recognize obvious HTML document roots, not HTML inside feed content.
  if (/^\s*<(?:html|head|body)(?=[\s/>])/i.test(masked)) {
    throw new Error('The feed response contained an HTML page instead of an RSS or Atom feed.');
  }
  const expression = /<(item|entry)(?=\s|>)(?:\s+(?:[^"'<>]|"[^"]*"|'[^']*')*)?>([\s\S]*?)<\/\1\s*>/gi;
  const blocks = [];
  let match;
  while (blocks.length < limit && (match = expression.exec(masked))) {
    const opening = match[0].match(/^<(?:item|entry)(?=\s|>)(?:\s+(?:[^"'<>]|"[^"]*"|'[^']*')*)?>/i)?.[0];
    const closing = match[0].match(/<\/(?:item|entry)\s*>$/i)?.[0];
    if (!opening || !closing) continue;
    const contentStart = match.index + opening.length;
    const contentEnd = match.index + match[0].length - closing.length;
    blocks.push(source.slice(contentStart, contentEnd));
  }
  return blocks;
}

const MAX_ATOM_DEPTH = 256;
const ATOM_NAMESPACE = 'http://www.w3.org/2005/Atom';
const ATOM_TEXT_FIELDS = new Set(['id', 'title', 'summary', 'content', 'published', 'updated', 'link']);

function decodeNamespaceUri(value) {
  return value.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-fA-F]+);/g, entity => {
    if (entity.startsWith('&#x')) return decodeCodePoint(entity.slice(3, -1), 16);
    if (entity.startsWith('&#')) return decodeCodePoint(entity.slice(2, -1), 10);
    return { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" }[entity];
  });
}

function atomTagAt(masked, start) {
  // Match one tag at the exact offset. Alternatives are disjoint, so quoted
  // attribute values (including >) cannot be mistaken for tag boundaries.
  const pattern = /<(\/?)([^\s<>/"'=!?]+)((?:[^"'<>]|"[^"]*"|'[^']*')*)>/y;
  pattern.lastIndex = start;
  const match = pattern.exec(masked);
  if (!match) throw new Error('Feed contains a malformed Atom element.');
  const closing = Boolean(match[1]);
  const selfClosing = !closing && match[3].trimEnd().endsWith('/');
  const raw = (selfClosing ? match[3].trimEnd().slice(0, -1) : match[3]).trimEnd();
  const attributes = new Map();
  const attribute = /\s+([^\s=<>/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let pos = 0;
  while (pos < raw.length) {
    attribute.lastIndex = pos;
    const part = attribute.exec(raw);
    if (closing || !part || attributes.has(part[1])) {
      throw new Error('Feed contains malformed Atom attributes.');
    }
    attributes.set(part[1], part[2] ?? part[3]);
    pos = attribute.lastIndex;
  }
  return { name: match[2], end: pattern.lastIndex, closing, selfClosing, attributes };
}

function applyNamespaces(attributes, bindings) {
  const previous = [];
  for (const [name, value] of attributes) {
    if (name !== 'xmlns' && !name.startsWith('xmlns:')) continue;
    const prefix = name === 'xmlns' ? '' : name.slice(6);
    // Reserved XML prefixes cannot name Atom elements.
    if (name !== 'xmlns' && (!prefix || prefix.includes(':') || prefix === 'xml' || prefix === 'xmlns')) continue;
    previous.push([prefix, bindings.has(prefix), bindings.get(prefix)]);
    bindings.set(prefix, decodeNamespaceUri(value));
  }
  return previous;
}

function restoreNamespaces(previous, bindings) {
  for (const [prefix, existed, value] of previous) {
    if (existed) bindings.set(prefix, value);
    else bindings.delete(prefix);
  }
}

function qualifiedName(name, bindings) {
  const pieces = name.split(':');
  if (pieces.length > 2 || pieces.some(piece => !piece)) return { local: '', atom: false };
  const prefix = pieces.length === 2 ? pieces[0] : '';
  return { local: pieces.at(-1), atom: bindings.get(prefix) === ATOM_NAMESPACE };
}

function collectAtomEntries(source, masked, limit) {
  const root = /^\s*<([^\s<>/"'=!?]+)(?=[\s/>])/.exec(masked);
  if (!root || !['feed', 'entry'].includes(root[1].split(':').at(-1))) return null;
  const start = root[0].lastIndexOf('<');
  const first = atomTagAt(masked, start);
  const bindings = new Map();
  applyNamespaces(first.attributes, bindings);
  // Retain support for existing namespace-less Atom and RSS. Explicit foreign
  // feed/entry namespaces must not fall through to the legacy bare-tag matcher.
  if (!qualifiedName(first.name, bindings).atom) {
    return first.name.includes(':') || bindings.get('') ? [] : null;
  }
  bindings.clear();

  const stack = [], entries = [];
  const finish = (frame, end) => {
    if (frame.field && !frame.record.fields.has(frame.field)) {
      frame.record.fields.set(frame.field, unescapeXml(source.slice(frame.contentStart, end)));
    }
    if (frame.entry) entries.push(frame.entry);
    restoreNamespaces(frame.previous, bindings);
  };

  for (let offset = start; offset < masked.length && entries.length < limit;) {
    const index = masked.indexOf('<', offset);
    if (index < 0) break;
    const tag = atomTagAt(masked, index);
    offset = tag.end;
    if (tag.closing) {
      const frame = stack.pop();
      if (!frame || frame.name !== tag.name) throw new Error('Feed contains mismatched Atom elements.');
      finish(frame, index);
      if (stack.length === 0) return entries;
      continue;
    }

    const previous = applyNamespaces(tag.attributes, bindings);
    const name = qualifiedName(tag.name, bindings);
    const parent = stack.at(-1);
    const frame = { name: tag.name, local: name.local, atom: name.atom, previous, contentStart: tag.end };
    // Only entries at the feed root (or the Atom Entry document itself) and
    // only their direct Atom children contribute. Extension markup and
    // namespace rebinding cannot supply article metadata.
    if (name.atom && name.local === 'entry' &&
        (!parent || (stack.length === 1 && parent.atom && parent.local === 'feed'))) {
      frame.entry = { fields: new Map(), links: [] };
    } else if (parent?.entry && name.atom && ATOM_TEXT_FIELDS.has(name.local)) {
      frame.field = name.local;
      frame.record = parent.entry;
      if (name.local === 'link' && parent.entry.links.length < 50) {
        const href = tag.attributes.get('href');
        const rel = tag.attributes.get('rel') || '';
        if (href) parent.entry.links.push({ href: unescapeXml(href), rel: unescapeXml(rel).toLowerCase() });
      }
    }
    if (tag.selfClosing) {
      frame.entry = undefined;
      finish(frame, tag.end);
      if (!parent) return entries;
    } else {
      if (stack.length >= MAX_ATOM_DEPTH) throw new RangeError('Atom feed exceeds the element nesting limit.');
      stack.push(frame);
    }
  }
  if (entries.length < limit && stack.length) throw new Error('Feed contains an unclosed Atom element.');
  return entries;
}

function atomRecord({ fields, links }) {
  const selected = links.find(link => !link.rel || link.rel === 'alternate') ||
    links.find(link => !['self', 'enclosure'].includes(link.rel));
  return {
    rawLink: selected?.href || fields.get('link') || '',
    title: fields.get('title') || '',
    publishedText: fields.get('published') || fields.get('updated') || '',
    description: fields.get('summary') || fields.get('content') || '',
    rawId: fields.get('id') || ''
  };
}

function legacyRecord(item) {
  const maskedItem = maskXmlSpecialSections(item);
  return {
    rawLink: feedLink(item, maskedItem),
    title: tag(item, 'title', maskedItem),
    publishedText: tag(item, 'pubDate', maskedItem) || tag(item, 'published', maskedItem) || tag(item, 'updated', maskedItem) || tag(item, 'dc:date', maskedItem),
    description: tag(item, 'description', maskedItem) || tag(item, 'summary', maskedItem) || tag(item, 'content:encoded', maskedItem) || tag(item, 'content', maskedItem),
    rawId: tag(item, 'guid', maskedItem) || tag(item, 'id', maskedItem)
  };
}

export function parseFeed(xml, maxItems = 25, baseUrl = '') {
  const source = String(xml ?? '');
  if (Buffer.byteLength(source, 'utf8') > MAX_FEED_XML_BYTES) {
    throw new RangeError('Feed exceeds ' + MAX_FEED_XML_BYTES + ' bytes.');
  }
  const limit = Number.isFinite(maxItems) ? Math.min(50, Math.max(1, Math.floor(maxItems))) : 25;
  const masked = maskXmlSpecialSections(source);
  const atomEntries = collectAtomEntries(source, masked, limit);
  const records = atomEntries !== null ? atomEntries.map(atomRecord) : collectFeedBlocks(source, limit, masked).map(legacyRecord);
  return records.map(({ rawLink, title, publishedText, description, rawId: explicitId }) => {
    let link = rawLink;
    if (rawLink) {
      try {
        const parsed = baseUrl ? new URL(rawLink, baseUrl) : new URL(rawLink);
        link = parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
      } catch {
        link = '';
      }
    }
    const publishedTime = publishedText ? Date.parse(publishedText) : NaN;
    const publishedAt = Number.isFinite(publishedTime) ? new Date(publishedTime).toISOString() : null;
    const identity = JSON.stringify([title, description, link]);
    const fallbackId = 'sha256:' + createHash('sha256').update(identity).digest('hex');
    const rawId = explicitId || link || fallbackId;
    // Keep indexed external IDs bounded even when an untrusted feed supplies
    // an unusually large GUID or article URL.
    const id = rawId.length > 500
      ? 'sha256:' + createHash('sha256').update(rawId).digest('hex')
      : rawId;
    return {
      id,
      title: title.slice(0, 500),
      description: description.slice(0, 5000),
      link: link.slice(0, 1000),
      published_at: publishedAt
    };
  }).filter(item => item.title && item.id);
}
