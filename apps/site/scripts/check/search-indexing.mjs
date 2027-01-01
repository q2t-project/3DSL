import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const dist = new URL('../../dist/', import.meta.url);
const read = file => readFile(new URL(file, dist), 'utf8');
const index = JSON.parse(await read('_data/library/library_index.json'));
const rules = [];
let current;
// Resolve the path patterns in the generated static Pages header file.
for (const line of (await read('_headers')).split(/\r?\n/)) {
  if (!line.trim() || line.startsWith('#')) continue;
  if (!/^\s/.test(line)) {
    const pattern = line.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/:[A-Za-z]\w*/g, '[^/]+').replaceAll('*', '.*');
    current = { pattern: new RegExp('^' + pattern + '$'), robots: [] };
    rules.push(current);
  } else if (/^\s+X-Robots-Tag:/i.test(line)) {
    current.robots.push(line.split(':').slice(1).join(':').trim());
  }
}
const noindex = pathname => rules.some(rule =>
  rule.pattern.test(pathname) && rule.robots.some(value => /\bnoindex\b/i.test(value)));
const htmlNoindex = html => /<meta\b[^>]*name="robots"[^>]*content="[^"]*\bnoindex\b/i.test(html);
const sitemap = await read('sitemap.xml').catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return ''; // Preview deliberately has no sitemap.
});
const entries = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
const origin = 'https://3dsl.jp';
let readers = 0;
for (const item of index.items.filter(item => !item.hidden)) {
  const base = '/library/' + item.slug;
  assert(!noindex(base + '/'), base + ': landing page is indexable');
  assert(!htmlNoindex(await read(base.slice(1) + '/index.html')), base + ': landing metadata is indexable');
  if (sitemap) assert(entries.includes(origin + base + '/'), base + ': in sitemap');
  const files = await readdir(new URL(base.slice(1) + '/', dist));
  if (files.includes('read')) {
    await read(base.slice(1) + '/read/index.html');
    for (const suffix of ['/read', '/read/', '/read/index.html']) assert(noindex(base + suffix), base + suffix);
    readers++;
  }
  assert(noindex(base + '/source.txt'), base + ': source noindex');
  assert(noindex(base + '/atlas.bin'), base + ': download noindex');
  assert(noindex('/_data/library/' + item.id + '/attachments/example.csv'), base + ': attachment noindex');
}
assert(readers > 0, 'public work readers exist');
assert(htmlNoindex(await read('app/viewer/index.html')), 'Viewer including query variants is noindex');
for (const route of [
  '/meta-atlas/source.txt', '/meta-atlas/legacy-source.txt', '/meta-atlas/versions/2.1.0-draft.7/source.txt',
  '/meta-atlas/reader-serif-OFL.txt', '/preview-reconstruction/contract_viewer/reader',
  '/preview-reconstruction/contract_viewer/reader.html',
]) assert(noindex(route), route);
const atlas = await read('meta-atlas/index.html');
assert(!noindex('/meta-atlas/') && !htmlNoindex(atlas), 'current atlas is indexable');
assert(atlas.includes('<link rel="canonical" href="' + origin + '/meta-atlas/">'));
if (sitemap) {
  assert(entries.includes(origin + '/meta-atlas/'), 'current atlas is in sitemap');
  assert.equal(new Set(entries).size, entries.length, 'unique search entrances');
  for (const url of entries) {
    const { pathname } = new URL(url);
    assert(!noindex(pathname), url + ': no header conflict');
    assert(!htmlNoindex(await read(pathname.slice(1) + 'index.html')), url + ': no meta conflict');
  }
}
console.log('[check:search-indexing] PASS ' + readers + ' readers; ' + entries.length + ' sitemap URLs; auxiliary paths noindex. Static build checks, not live Google indexing.');
