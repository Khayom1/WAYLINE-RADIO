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

function collectFeedBlocks(source, limit) {
  const masked = maskXmlSpecialSections(source);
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

export function parseFeed(xml, maxItems = 25, baseUrl = '') {
  const source = String(xml ?? '');
  if (Buffer.byteLength(source, 'utf8') > MAX_FEED_XML_BYTES) {
    throw new RangeError('Feed exceeds ' + MAX_FEED_XML_BYTES + ' bytes.');
  }
  const limit = Number.isFinite(maxItems) ? Math.min(50, Math.max(1, Math.floor(maxItems))) : 25;
  const blocks = collectFeedBlocks(source, limit);
  return blocks.map(item => {
    const maskedItem = maskXmlSpecialSections(item);
    const rawLink = feedLink(item, maskedItem);
    let link = rawLink;
    if (rawLink) {
      try {
        const parsed = baseUrl ? new URL(rawLink, baseUrl) : new URL(rawLink);
        link = parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
      } catch {
        link = '';
      }
    }
    const title = tag(item, 'title', maskedItem);
    const publishedText = tag(item, 'pubDate', maskedItem) || tag(item, 'published', maskedItem) || tag(item, 'updated', maskedItem) || tag(item, 'dc:date', maskedItem);
    const publishedTime = publishedText ? Date.parse(publishedText) : NaN;
    const publishedAt = Number.isFinite(publishedTime) ? new Date(publishedTime).toISOString() : null;
    const description = tag(item, 'description', maskedItem) || tag(item, 'summary', maskedItem) || tag(item, 'content:encoded', maskedItem) || tag(item, 'content', maskedItem);
    const identity = JSON.stringify([title, description, link]);
    const fallbackId = 'sha256:' + createHash('sha256').update(identity).digest('hex');
    const rawId = tag(item, 'guid', maskedItem) || tag(item, 'id', maskedItem) || link || fallbackId;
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
