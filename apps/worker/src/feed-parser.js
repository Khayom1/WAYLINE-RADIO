import { createHash } from 'node:crypto';
function validXml10CodePoint(codePoint) {
  return codePoint === 0x9 || codePoint === 0xA || codePoint === 0xD ||
    (codePoint >= 0x20 && codePoint <= 0xD7FF) ||
    (codePoint >= 0xE000 && codePoint <= 0xFFFD) ||
    (codePoint >= 0x10000 && codePoint <= 0x10FFFF);
}

function decodeCodePoint(value, radix) {
  const codePoint = Number.parseInt(value, radix);
  if (!Number.isInteger(codePoint) || !validXml10CodePoint(codePoint)) return '\uFFFD';
  return String.fromCodePoint(codePoint);
}

function unescapeXml(value) {
  const cdata = [];
  // NUL and SOH are invalid XML 1.0 characters and are replaced in source
  // text before this marker is introduced, so feed content cannot forge it.
  const marker = '\u0000WAYLINECDATA';
  const markerEnd = '\u0001';
  const invalidXmlCharacters = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
  const protectedValue = String(value || '').replace(invalidXmlCharacters, '\uFFFD').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, content) => {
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
  return decoded.replace(markerPattern, (_, index) => String(cdata[Number(index)] || '')
    .replace(invalidXmlCharacters, '\uFFFD')
    .replace(/<[^>]*>/g, ' ')
  ).replace(/\s+/g, ' ').trim();
}

function tag(item, name) {
  const expression = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i');
  return unescapeXml(item.match(expression)?.[1] || '');
}

function feedLink(item) {
  const links = [...String(item || '').matchAll(/<link\b([^>]*)\/?>(?:\s*<\/link>)?/gi)].map(match => {
    const attributes = match[1] || '';
    const href = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2] || '';
    const rel = attributes.match(/\brel\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase() || '';
    return { href: unescapeXml(href), rel };
  }).filter(link => link.href);
  const selected = links.find(link => !link.rel || link.rel === 'alternate') ||
    links.find(link => !['self', 'enclosure'].includes(link.rel));
  return selected?.href || tag(item, 'link');
}

export function parseFeed(xml, maxItems = 25, baseUrl = '') {
  const limit = Number.isFinite(maxItems) ? Math.min(50, Math.max(1, Math.floor(maxItems))) : 25;
  const blocks = [...String(xml || '').matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0, limit);
  return blocks.map(match => {
    const item = match[2];
    const rawLink = feedLink(item);
    let link = rawLink;
    if (rawLink && baseUrl) {
      try {
        const parsed = new URL(rawLink, baseUrl);
        link = parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : '';
      } catch {
        link = '';
      }
    }
    const title = tag(item, 'title');
    const publishedText = tag(item, 'pubDate') || tag(item, 'published') || tag(item, 'updated') || tag(item, 'dc:date');
    const publishedTime = publishedText ? Date.parse(publishedText) : NaN;
    const publishedAt = Number.isFinite(publishedTime) ? new Date(publishedTime).toISOString() : null;
    const description = tag(item, 'description') || tag(item, 'summary') || tag(item, 'content:encoded') || tag(item, 'content');
    const identity = JSON.stringify([title, description, link]);
    const fallbackId = 'sha256:' + createHash('sha256').update(identity).digest('hex');
    const rawId = tag(item, 'guid') || tag(item, 'id') || link || fallbackId;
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
