// HG2: verify generated HTML, real list logic, and optional local Chromium.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { escapeHTML } from 'astro/runtime/server/index.js';
import { comparisonFields, modelEntries } from '../../src/lib/libraryPresentation.ts';
import { chromiumPort } from './chromium-port.mjs';
import { libraryFileBrowserFixture } from './library-file-browser.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import vm from 'node:vm';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(site, 'dist');
const read = (p) => fs.readFile(path.join(dist, p), 'utf8');
const html = await read('library/index.html');
const index = JSON.parse(await read('_data/library/library_index.json'));
const publicItems = index.items.filter((item) => !item.hidden);
const staticCardIds = [...html.matchAll(/<article\b[^>]*\bdata-library-id="([^"]+)"[^>]*>/g)].map((match) => match[1]);
console.log('[check:content-readability] STATIC_CARD_IDS ' + JSON.stringify(staticCardIds));
assert.deepEqual([...staticCardIds].sort(), publicItems.map((item) => item.id).sort(), 'initial HTML contains exactly one article per public work');
assert.equal(new Set(staticCardIds).size, staticCardIds.length, 'static article IDs are unique');
for (const item of index.items) assert.equal(html.includes(`data-library-id="${item.id}"`), !item.hidden, `${item.id}: public/hidden contract`);
const nameIndex = html.match(/<details\b[^>]*\bid="work-index"[^>]*>([\s\S]*?)<\/details>/)?.[1] ?? '';
const indexLinks = [...nameIndex.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(indexLinks.sort(), publicItems.map(item => typeof item.page === 'string' ? item.page : `/library/${item.slug}/`).sort(),
  'name index includes every visible work exactly once, even without JavaScript');
if (publicItems.length) assert(nameIndex.includes(`全${publicItems.length}作品`), 'total comes from the published list');

// The editorial source decides whether a comparison is expected, even if the
// template omitted the entire block. Search metadata is not reader-facing text.
function checkModelEntry(id, model, card, detail) {
  assert(model, id + ': missing modelEntries record');
  const hasExample = comparisonFields.some(key => Object.hasOwn(model, key));
  const fields = ['heading', 'structure', 'keyRelation', 'question'];
  if (hasExample) fields.push(...comparisonFields);
  for (const key of fields) {
    assert(typeof model[key] === 'string' && model[key].trim(), id + ': missing ' + key);
  }

  const entry = 'data-model-intro="' + id + '"';
  for (const [page, html] of [['card', card], ['detail', detail]]) {
    const start = html.indexOf(entry);
    const end = html.indexOf('</div>', start);
    assert(start >= 0 && end > start && html.slice(start, end).includes(escapeHTML(model.structure)),
      id + ': missing structure on ' + page);
  }
  const introEnd = detail.indexOf('</div>', detail.indexOf(entry));
  if (model.guideLabel) {
    const opt = detail.indexOf('id="example-guide"');
    assert(opt > introEnd && opt < detail.indexOf('id="reading-diagram"'), id + ': opt-in example reader');
  }
  if (!hasExample) {
    assert(!detail.includes('data-model-example='), id + ': unexpected comparison');
    return;
  }

  const panel = detail.match(new RegExp('<details\\b[^>]*\\sdata-model-example="' + RegExp.escape(id) + '"[^>]*>'));
  assert(panel && panel.index > introEnd, id + ': missing comparison after structure');
  assert(!/\sopen(?:[\s=>])/.test(panel[0]), id + ': example is optional');
  // The condition question is itself a nested <details>.
  const comparison = detail.slice(panel.index);
  let depth = 0;
  for (const match of comparison.matchAll(/<\/?details\b[^>]*>/g)) {
    depth += match[0].startsWith('</') ? -1 : 1;
    if (depth) continue;
    const block = comparison.slice(0, match.index);
    for (const name of ['data-example-mapping', 'data-example-limit']) {
      assert(block.includes(name), id + ': ' + name);
    }
    for (const key of comparisonFields) {
      assert(block.includes(escapeHTML(model[key])), id + ': missing comparison text ' + key);
    }
    return;
  }
  assert.fail(id + ': unclosed comparison');
}

// A new public ID must pass or fail without being registered in this check.
{
  const id = '99010101';
  const base = { heading: '骨格', structure: '条件と関係', keyRelation: '関係', question: '問い' };
  const model = { ...base, type: '設例', example: '場面', mapping: '対応', vary: '変更', answer: '結果', limit: '範囲' };
  const intro = `<div data-model-intro="${id}">条件と関係</div>`;
  const example = `<details data-model-example="${id}"><summary>設例</summary>場面<p data-example-mapping>対応</p><details><summary>変更</summary>結果</details><p data-example-limit>範囲</p></details>`;
  checkModelEntry(id, base, intro, intro);
  checkModelEntry(id, model, intro, intro + example);
  assert.throws(() => checkModelEntry(id, undefined, '', ''), /missing modelEntries/);
  assert.throws(() => checkModelEntry(id, model, '', ''), /missing structure/);
  assert.throws(() => checkModelEntry(id, model, intro, intro), /missing comparison/);
  assert.throws(() => checkModelEntry(id, { ...base, example: '場面' }, intro, intro), /missing type/);
}

for (const item of publicItems) {
  const card = html.match(new RegExp('<article\\b[^>]*data-library-id="' + item.id + '"[^>]*>([\\s\\S]*?)</article>'))?.[1] ?? '';
  const detail = await read('library/' + item.slug + '/index.html');
  const viewerHref = card.match(/<a\b[^>]*\breading-viewer\b[^>]*href="([^"]+)"/)?.[1];
  assert.equal(new URL(viewerHref?.replaceAll('&amp;', '&'), 'https://3dsl.jp/').searchParams.get('title'),
    item.title, item.id + ': list Viewer receives a human-readable title');
  checkModelEntry(item.id, modelEntries[item.id], card, detail);
  if (item.published_at) assert(card.includes('datetime="' + item.published_at + '"'), item.id + ': public card shows first publication');
  if (item.republished_at && item.republished_at !== item.published_at) {
    assert(card.includes('datetime="' + item.republished_at + '"'), item.id + ': card shows republication');
  } else {
    assert(!card.includes('掲載更新日'), item.id + ': first publication is shown only once');
  }
}
for (const item of publicItems) assert.match(html, new RegExp(`data-library-id="${item.id}"[^>]*data-search="${item.id} `), `${item.id}: visible ID is searchable`);
// The C previews are approved renders rather than reduced SVGs. Check that
// the exact reviewed image and movie bytes ship with every public card.
const motionManifest = JSON.parse(await fs.readFile(path.join(site, 'src/works/library-previews/manifest.json'), 'utf8'));
for (const item of publicItems) {
  const card = html.match(new RegExp('<article\\b[^>]*data-library-id="' + item.id + '"[^>]*>([\\s\\S]*?)</article>'))?.[1] ?? '';
  const still = card.match(/<img\b[^>]*src="([^"]+\.webp)"/)?.[1];
  const video = card.match(/data-video="([^"]+\.mp4)"/)?.[1];
  assert(still && video && !card.includes('<video'), item.id + ': still and deferred playback');
  assert.equal(createHash('sha256').update(await fs.readFile(path.join(dist, still))).digest('hex'), motionManifest[item.id].posterSha256);
  assert.equal(createHash('sha256').update(await fs.readFile(path.join(dist, video))).digest('hex'), motionManifest[item.id].motionSha256);
}
for (const p of ['docs/works/knowledge-questions', 'docs/usage/first-work']) {
  assert(html.includes(`href="/${p}/"`), `learning entry: ${p}`);
  assert(await fs.stat(path.join(dist, p, 'index.html')), `learning destination: ${p}`);
}
const faq = await read('faq/index.html');
assert(!faq.includes('SSOT: packages/docs/faq') && !faq.includes('短い回答を揃えていく'), 'FAQ uses reader-facing copy');
const source = await fs.readFile(path.join(site, 'src/pages/library/index.astro'), 'utf8');
const script = source.match(/<script is:inline>([\s\S]*?)<\/script>/)?.[1];
assert(script, 'inline enhancement script exists');
const generated = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((match) => match[1]).filter((text) => text.includes('library-controls'));
console.log('[check:content-readability] GENERATED_SCRIPTS ' + JSON.stringify(generated));
assert.equal(generated.length, 1, 'one generated enhancement script');
new vm.Script(generated[0]);

// Run the actual inline script with 45 fixture cards, not a second implementation.
const cards = Array.from({ length: 45 }, (_, i) => ({
  dataset: { libraryId: String(i).padStart(3, '0'), title: `作品${String(i).padStart(3, '0')}`, published: i === 0 ? '' : `2025-12-${String(28 - i % 28).padStart(2, '0')}`, date: `2026-01-${String(i % 28 + 1).padStart(2, '0')}`, search: `${String(i).padStart(3, '0')} 作品${String(i).padStart(3, '0')} ${i % 2 ? 'odd' : 'even'}${i === 0 ? ' ＡＢＣ ｶﾀｶﾅ' : ''}` }, hidden: false,
}));
const elements = Object.fromEntries(['library-controls', 'library-pager', 'search', 'sort', 'library-view', 'prev', 'next', 'page-info', 'library-empty', 'clear-search', 'work-index'].map((id) => [id, {
  value: id === 'sort' ? 'new' : '', hidden: true, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; },
  focus() { this.focused = true; },
}]));
const grid = { classList: { toggle(name, enabled) { grid[name] = enabled; } }, children: [...cards], listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, querySelectorAll(selector) { return selector === '[data-library-id]' ? cards : []; }, appendChild(card) { this.children.splice(this.children.indexOf(card), 1); this.children.push(card); } };
elements.cards = grid;
const browser = {
  location: new URL('https://3dsl.jp/library/?test=1'), scrollY: 0, listeners: {},
  history: { state: null, replaceState(_state, _title, url) { browser.location = new URL(url); } },
  addEventListener(type, fn) { this.listeners[type] = fn; },
  dispatchEvent() {},
  scrollTo(_x, y) { this.scrollY = y; },
};
function loadList() {
  vm.runInNewContext(script, { document: { getElementById: (id) => elements[id] }, window: browser, URL, Event });
  browser.listeners.pageshow();
}
loadList();
const visible = () => grid.children.filter((card) => !card.hidden);
for (const mode of ['compact', 'full']) {
  elements['library-view'].value = mode;
  elements['library-view'].listeners.change();
  assert.equal(grid.compact, mode === 'compact');
  assert.equal(browser.location.searchParams.get('view'), mode === 'compact' ? mode : null);
}
assert.equal(visible().length, 20); assert.equal(elements['library-controls'].hidden, false); assert.equal(elements.prev.disabled, true);
elements.next.listeners.click(); assert.equal(visible().length, 20);
elements.next.listeners.click(); assert.equal(visible().length, 5); assert.equal(elements.next.disabled, true);
elements.prev.listeners.click(); assert.equal(visible().length, 20);
elements.search.value = 'even'; elements.search.listeners.input(); assert.equal(visible().length, 20); assert(visible().every((c) => c.dataset.search.includes('even')));
elements.search.value = 'no-such-work'; elements.search.listeners.input(); assert.equal(visible().length, 0); assert.equal(elements['library-empty'].hidden, false);
elements.search.value = ''; elements.search.listeners.input(); assert.equal(visible().length, 20);
elements.sort.value = 'title'; elements.sort.listeners.change(); assert.equal(visible()[0].dataset.title, '作品000');
elements.sort.value = 'old'; elements.sort.listeners.change(); assert.equal(visible()[0].dataset.date, '2026-01-01');
elements.sort.value = 'published'; elements.sort.listeners.change();
assert.equal(visible()[0].dataset.libraryId, '028', 'first publication uses its own timestamp');
assert.equal(grid.children.at(-1).dataset.libraryId, '000', 'missing first publication is last');
loadList(); assert.equal(elements.sort.value, 'published', 'new sort mode restores from the URL');
elements.sort.value = 'new'; elements.sort.listeners.change(); assert.equal(visible()[0].dataset.date, '2026-01-28');
for (const query of ['abc', 'カタカナ', 'ＡＢＣ　カタカナ']) {
  elements.search.value = query; elements.search.listeners.input();
  assert.equal(visible().length, 1); assert.equal(visible()[0].dataset.libraryId, '000');
}
elements.search.value = '００７'; elements.search.listeners.input(); assert.equal(visible()[0].dataset.libraryId, '007');
elements.search.value = ' even　作品 '; elements.search.listeners.input(); assert.equal(visible().length, 20); assert(visible().every(c=>Number(c.dataset.libraryId)%2===0));
elements.search.value = 'no-such-work'; elements.search.listeners.input(); assert.equal(elements['page-info'].textContent, '0作品'); assert.equal(elements.prev.hidden, true); assert.equal(elements.next.hidden, true);
assert.equal(elements['work-index'].open, true, 'a zero-result search exposes the complete name index');
const entryLink = { href: 'https://3dsl.jp/library/001/', classList: { contains: () => false } };
browser.scrollY = 123;
elements['work-index'].listeners.click({ target: { closest: () => entryLink } });
const entryList = new URLSearchParams(new URL(entryLink.href).searchParams.get('list'));
assert.equal(entryList.get('q'), 'no-such-work');
assert.equal(entryList.get('index'), '1');
assert.equal(entryList.get('scroll'), '123');
assert.equal(elements['clear-search'].hidden, false);
elements['clear-search'].listeners.click(); assert.equal(elements.search.value, ''); assert.equal(visible().length, 20); assert.equal(elements.search.focused, true); assert.equal(elements['clear-search'].hidden, true); assert.equal(elements.next.hidden, false); assert.equal(elements.sort.value, 'new');
assert.equal(elements['work-index'].open, false, 'clearing a failed search brings the cards back into view');
elements['work-index'].open = true;
assert.equal(new Set(grid.children).size, 45, 'no card loss or duplicate nodes');
elements.search.value = 'even'; elements.search.listeners.input();
elements.sort.value = 'old'; elements.sort.listeners.change();
elements.next.listeners.click(); browser.scrollY = 320;
const pageTwo = visible().map(c => c.dataset.libraryId);
assert.equal(pageTwo.length, 3);
const viewer = { href: 'https://3dsl.jp/app/viewer/?model=fixture', classList: { contains: name => name === 'reading-viewer' } };
grid.listeners.click({ target: { closest: () => viewer } });
const back = new URL(viewer.href).searchParams.get('return');
const viewerReturn = new URL(back, browser.location);
for (const key of ['q', 'sort', 'page', 'scroll']) {
  assert.equal(viewerReturn.searchParams.get(key), browser.location.searchParams.get(key), 'links retain ' + key);
}
assert(!viewerReturn.searchParams.has('test'), 'unrelated entry parameters stay on the list');
browser.scrollY = 0;
elements['work-index'].open = false;
loadList();
assert.equal(elements['work-index'].open, true, 'restores expanded name index before restoring scroll');
assert.equal(elements.search.value, 'even'); assert.equal(elements.sort.value, 'old');
assert.deepEqual(visible().map(c => c.dataset.libraryId), pageTwo);
assert.equal(browser.scrollY, 320); assert.equal(browser.location.searchParams.get('test'), '1');
browser.location = new URL('https://3dsl.jp/library/?page=Infinity&sort=unknown&scroll=-1');
browser.scrollY = 0; loadList();
assert.equal(elements.sort.value, 'new'); assert.equal(elements.prev.disabled, true); assert.equal(browser.scrollY, 0);
console.log('[check:content-readability] PASS static cards/hidden/learning links/FAQ; 45-card search/sort/paging, ID/width/case/kana/AND matching, no-results and focused clear');

const chrome = ['google-chrome', 'chromium', 'chromium-browser'].find((name) => spawnSync(name, ['--version'], { encoding: 'utf8' }).status === 0);
if (!chrome) {
  console.log('[check:content-readability] BROWSER SKIP: Chromium not installed; static/VM checks are not browser checks.');
} else {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), '3dsl-hg2-'));
  const libraryFixture = await libraryFileBrowserFixture(dist);
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (libraryFixture.serve(decodeURIComponent(url.pathname), res)) return;
      let file = path.resolve(dist, '.' + decodeURIComponent(url.pathname));
      if (!file.startsWith(dist + path.sep) && file !== dist) { res.writeHead(403).end(); return; }
      if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
      const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(file)] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type }); res.end(await fs.readFile(file));
    } catch { res.writeHead(404).end('Not found'); }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const proc = spawn(chrome, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${dir}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let ws;
  try {
    const port = await chromiumPort(proc, dir);
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener('open', resolve, { once: true }); ws.addEventListener('error', reject, { once: true }); });
    let seq = 0;
    const pending = new Map();
    const errors = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.method === 'Runtime.exceptionThrown') {
        const detail = msg.params.exceptionDetails;
        errors.push({ text: detail.text, description: detail.exception?.description, url: detail.url, line: detail.lineNumber });
        console.log('[check:content-readability] BROWSER_EXCEPTION ' + JSON.stringify(errors.at(-1)));
      }
      const entry = pending.get(msg.id);
      if (entry) { pending.delete(msg.id); clearTimeout(entry.timer); msg.error ? entry.reject(new Error(JSON.stringify(msg.error))) : entry.resolve(msg.result); }
    });
    function cmd(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++seq; const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
        pending.set(id, { resolve, reject, timer }); ws.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const result = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      assert(!result.exceptionDetails, 'browser evaluation succeeded'); return result.result.value;
    }
    await cmd('Page.enable'); await cmd('Runtime.enable');
    const results = [];
    for (const javascript of [false, true]) {
      await cmd('Emulation.setScriptExecutionDisabled', { value: !javascript });
      for (const width of [360, 390, 1280]) {
        await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await cmd('Page.navigate', { url: origin + `/library/?hg2=${javascript}-${width}` });
        for (let i = 0; i < 100; i++) {
          if (await evaluate(`location.search === '?hg2=${javascript}-${width}' && document.readyState === 'complete'`)) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        const actual = await evaluate(`({width:innerWidth, scroll:document.documentElement.scrollWidth, total:document.querySelectorAll('[data-library-id]').length, visible:[...document.querySelectorAll('[data-library-id]')].filter(e=>getComputedStyle(e).display!=='none').length, controls:!document.getElementById('library-controls').hidden, scripts:[...document.scripts].filter(s=>s.textContent.includes('library-controls')).map(s=>({type:s.type,chars:s.textContent.length})), state:document.readyState})`);
        console.log('[check:content-readability] BROWSER_CASE ' + JSON.stringify({ javascript, ...actual }));
        assert.equal(actual.width, width); assert(actual.scroll <= width + 1, `no horizontal overflow: ${JSON.stringify(actual)}`);
        assert.equal(actual.total, publicItems.length); assert.equal(actual.visible, javascript ? Math.min(20, publicItems.length) : publicItems.length); assert.equal(actual.controls, javascript, 'enhancement controls match JS availability');
        if (javascript) {
          const clear = async () => {
            await evaluate(`document.getElementById('clear-search').focus()`);
            await cmd('Input.dispatchKeyEvent', {type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
            await cmd('Input.dispatchKeyEvent', {type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
            assert.equal(await evaluate(`document.getElementById('search').value`), '');
            assert.equal(await evaluate(`document.activeElement.id`), 'search');
            assert.equal(await evaluate(`document.getElementById('clear-search').hidden`), true);
          };
          await evaluate(`document.getElementById('search').focus()`);
          await cmd('Input.insertText', {text:'__no_such_work__'});
          assert.equal(await evaluate(`document.querySelectorAll('[data-library-id]:not([hidden])').length`), 0);
          assert.equal(await evaluate(`document.getElementById('page-info').textContent`), '0作品');
          assert.equal(await evaluate(`document.getElementById('work-index').open`), true);
          assert.equal(await evaluate(`document.getElementById('prev').hidden && document.getElementById('next').hidden`), true);
          await clear();
          assert.equal(await evaluate(`document.querySelectorAll('[data-library-id]:not([hidden])').length`), Math.min(20,publicItems.length));
          for (const [id, phrase] of [
            ['26120302', '株主'], ['26122002', '売れ残'], ['26122005', '１２箱'], ['26120901', '財務会計 返済後'],
            ['26121101', 'ウィトゲンシュタイン'], ['26122004', '痕跡 消失'], ['26111901', '共通原因 配線Ｂで切る'],
          ]) {
            if (!publicItems.some(item => item.id === id)) continue;
            await cmd('Input.insertText', {text:phrase});
            assert(await evaluate(`document.querySelector('[data-library-id="${id}"]:not([hidden])') !== null`), phrase + ': matches ' + id);
            await clear();
          }
          const first = publicItems[0];
          const wideId = first.id.replace(/[0-9]/g, d=>String.fromCharCode(d.charCodeAt(0)+0xfee0));
          for (const query of [wideId, wideId + '　' + first.title]) {
            await cmd('Input.insertText', {text:query});
            assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-library-id]:not([hidden])')].map(e=>e.dataset.libraryId)`), [first.id]);
            await clear();
          }
        }
        results.push({ javascript, ...actual });
      }
    }
    console.log('[check:content-readability] BROWSER PASS ' + JSON.stringify(results));
    console.log('[check:library-search] PASS 360/390/1280px: native text input, no-results count, full-width ID and multi-word matching, native clear and focus return; original static cards with JavaScript disabled.');
    console.log('[check:content-readability] Browser scope: generated Library HTML only; not Android, WebGL, AdSense rendering, or production deployment.');

    // Exercise the actual published comparison controls as well as their HTML.
    // Representative ordinary/opt-in detail routes are selected from the SSOT.
    const ordinary = publicItems.find(item => modelEntries[item.id].example && !modelEntries[item.id].guideLabel);
    const guided = publicItems.find(item => modelEntries[item.id].guideLabel);
    const noExample = publicItems.find(item => !modelEntries[item.id].example);
    async function navigate(url, ready) {
      await cmd('Page.navigate', { url });
      for (let attempt = 0; attempt < 300; attempt++) {
        if (await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState !== 'loading' && (${ready})`)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.fail('Timed out waiting for comparison page: ' + url);
    }
    async function activate(selector) {
      assert(await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el || !el.getClientRects().length) return false; el.focus(); return document.activeElement === el; })()`), selector + ': focusable control');
      await cmd('Input.dispatchKeyEvent', {type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r', unmodifiedText:'\r'});
      await cmd('Input.dispatchKeyEvent', {type:'keyUp', key:'Enter', code:'Enter', windowsVirtualKeyCode:13});
    }
    for (const width of [390, 1280]) {
      await cmd('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      await navigate(origin + '/?comparison=' + width, "document.readyState === 'complete' && !!document.querySelector('#works #cards')");
      const homeCards = await evaluate(`[...document.querySelectorAll('#works article[aria-labelledby]')].map(card => ({
        id: card.getAttribute('aria-labelledby').replace(/^topic-/, ''),
        button: !!card.querySelector('button.example'), panel: !!card.querySelector('.ex[hidden]')
      }))`);
      assert(homeCards.length, 'Home includes featured works');
      for (const card of homeCards) {
        assert.equal(card.button, !!modelEntries[card.id]?.example, card.id + ': Home comparison control');
        assert.equal(card.panel, card.button, card.id + ': Home comparison initially closed');
      }
      if (await evaluate("!!document.querySelector('#works article:not([hidden]) button.example')")) {
        const button = '#works article:not([hidden]) button.example';
        // Scope the first matching button by its generated aria-controls.
        const controls = await evaluate(`document.querySelector(${JSON.stringify(button)}).getAttribute('aria-controls')`);
        const target = `button[aria-controls="${controls}"]`;
        await activate(target);
        assert(await evaluate(`!document.getElementById(${JSON.stringify(controls)}).hidden && document.querySelector(${JSON.stringify(target)}).getAttribute('aria-expanded') === 'true'`), 'Home comparison opens');
        await activate(target);
        assert(await evaluate(`document.getElementById(${JSON.stringify(controls)}).hidden && document.querySelector(${JSON.stringify(target)}).getAttribute('aria-expanded') === 'false'`), 'Home comparison closes');
      }
      for (const item of [ordinary, guided, noExample].filter(Boolean)) {
        const url = origin + '/library/' + item.slug + '/?comparison=' + width;
        await navigate(url, "!!document.querySelector('[data-model-intro]')");
        if (modelEntries[item.id].example) {
          assert(await evaluate("document.querySelector('#example-comparison')?.open === false && document.querySelector('#back-to-relation')?.hidden === false"), item.id + ': closed comparison and return control');
          await activate('#example-comparison > summary');
          assert(await evaluate("document.querySelector('#example-comparison').open && document.querySelector('[data-example-mapping]').getClientRects().length > 0"), item.id + ': comparison opens');
          await activate('#example-comparison details > summary');
          assert(await evaluate("document.querySelector('#example-comparison details').open"), item.id + ': condition opens');
          await activate('#back-to-relation');
          assert(await evaluate("!document.querySelector('#example-comparison').open && document.activeElement === document.querySelector('[data-model-intro]')"), item.id + ': closes and restores focus');
          await navigate(url + '#example-comparison', "document.querySelector('#example-comparison')?.open");
        } else {
          assert(await evaluate("!document.querySelector('#example-comparison, #back-to-relation')"), item.id + ': no empty comparison');
        }
        if (modelEntries[item.id].guideLabel) {
          await navigate(url + '&guide=1#reading-diagram', "document.getElementById('example-guide')?.open");
        }
        console.log('[check:comparison-browser] PASS ' + item.id + ' ' + width + 'px');
      }
    }
    console.log('[check:comparison-browser] PASS Home comparison controls and detail open/close/return/direct links at 390/1280px');
    await libraryFixture.check({cmd, evaluate, origin});
  } finally {
    ws?.close(); proc.kill('SIGTERM'); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

await import("./meal-mobile.mjs");
