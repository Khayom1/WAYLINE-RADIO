import { createHash } from 'node:crypto';
function decodeCodePoint(value, radix) {
  const codePoint = Number.parseInt(value, radix);
  if (!Number.isInteger(codePoint) || codePoint < 0 || codePoint > 0x10ffff ||
      (codePoint >= 0xd800 && codePoint <= 0xdfff)) return '\uFFFD';
  return String.fromCodePoint(codePoint);
}

function unescapeXml(value) {
  return String(value || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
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
}

function tag(item, name) {
  const expression = new RegExp('<' + name + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + name + '>', 'i');
  return unescapeXml(item.match(expression)?.[1] || '');
}

export function parseFeed(xml, maxItems = 25, baseUrl = '') {
  const limit = Number.isFinite(maxItems) ? Math.min(50, Math.max(1, Math.floor(maxItems))) : 25;
  const blocks = [...String(xml || '').matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].slice(0, limit);
  return blocks.map(match => {
    const item = match[2];
    const rawLink = tag(item, 'link') || item.match(/<link[^>]+href=["']([^"']+)/i)?.[1] || '';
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
    const description = tag(item, 'description') || tag(item, 'summary') || tag(item, 'content:encoded') || tag(item, 'content');
    const identity = title + '\\0' + description + '\\0' + link;
    const fallbackId = 'sha256:' + createHash('sha256').update(identity).digest('hex');
    const id = tag(item, 'guid') || tag(item, 'id') || link || fallbackId;
    return {
      id,
      title: title.slice(0, 500),
      description: description.slice(0, 5000),
      link: link.slice(0, 1000)
    };
  }).filter(item => item.title && item.id);
}
