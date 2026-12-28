import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../apps/web/index.html', import.meta.url), 'utf8');

test('listener playback status is announced politely and atomically', () => {
  assert.match(html, /id="playerMessage"[^>]*role="status"[^>]*aria-live="polite"[^>]*aria-atomic="true"/);
});

test('playback control exposes a programmatic label before a station is selected', () => {
  assert.match(html, /<button id="playButton"[^>]*aria-label="Play or pause"[^>]*disabled>/);
});

const css = await readFile(new URL('../apps/web/css/style.css', import.meta.url), 'utf8');

test('listener typography uses only device fonts and explicit system fallbacks', () => {
  assert.doesNotMatch(css, /@import|@font-face|fonts\.(googleapis|gstatic)\.com/i);
  const fontShorthands = [...css.matchAll(/(?:^|[;{])font:([^;}]+)/g)].map(match => match[1]);
  const namedFaces = fontShorthands.filter(value => /DM Sans|Space Grotesk/.test(value));
  assert.ok(namedFaces.length >= 7);
  for (const value of namedFaces) assert.match(value, /,system-ui,sans-serif\s*$/);
});

test('announcement preference label provides a wrapping full-width touch target', () => {
  const label = css.match(/\.announcement-auto-play\{([^}]+)\}/)?.[1];
  const input = css.match(/\.announcement-auto-play input\{([^}]+)\}/)?.[1];
  const text = css.match(/\.announcement-auto-play span\{([^}]+)\}/)?.[1];
  assert.match(label, /(?:^|;)width:100%;/);
  assert.match(label, /(?:^|;)min-height:44px;/);
  assert.match(label, /(?:^|;)font-size:12px;/);
  assert.match(input, /(?:^|;)flex:0 0 18px;/);
  assert.match(text, /overflow-wrap:anywhere/);
  assert.match(html, /<label class="announcement-auto-play" for="announcementAutoPlay"><input id="announcementAutoPlay" type="checkbox"/);
});

const rule=selector=>{
 const escaped=selector.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const result=css.match(new RegExp(escaped+'\\{([^}]+)\\}'));
 assert.ok(result,selector);
 return Object.fromEntries(result[1].split(';').filter(Boolean).map(v=>v.split(':').map(p=>p.trim())));
};
const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
 .map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);

test('interactive discovery and link controls have distinguishable boundaries',()=>{
 const palette=rule(':root');
 assert.match(palette['--control-line'],/^#[0-9a-f]{6}$/);
 for(const surface of [palette['--bg'],palette['--panel'],'#14252a','#142d2a','#17282c','#111b20','#1b4740']){
  assert.ok(contrast(palette['--control-line'],surface)>=3,surface);
 }
 for(const selector of ['.header-actions select','.station-card','.station-filters input[type=search]','.station-favorite','.favorite-manager-row button,.clear-favorites','#showStationLink,#stationLinkValue']){
  assert.equal(rule(selector).border,'1px solid var(--control-line)',selector);
 }
 assert.equal(rule('.message-card').border,'1px solid var(--line)');
});
test('header, discovery and selection-only link targets fit narrow widths',()=>{
 for(const selector of ['.brand','.header-actions select','.admin-link','.station-filters input[type=search]','#showStationLink,#stationLinkValue']){
  const s=rule(selector);assert.equal(s['min-height'],'44px',selector);assert.equal(s['min-width'],'44px',selector);
 }
 assert.equal(rule('.listen-header')['flex-wrap'],'wrap');
 assert.equal(rule('.header-actions')['flex-wrap'],'wrap');
 assert.equal(rule('.station-filters input[type=search]').flex,'1 1 120px');
 assert.equal(rule('.favorites-filter input').flex,'0 0 18px');
 assert.equal(rule('.station-link-panel[hidden],.station-link-panel [hidden]').display,'none');
 assert.match(html,/<input id="stationLinkValue" type="text" readonly hidden/);
});
