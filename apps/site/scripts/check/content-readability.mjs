// HG2: verify generated HTML, real list logic, and optional local Chromium.
import assert from 'node:assert/strict';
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
const reviewedWorks = new Set(["26111901", "26112101", "26112201", "26120301", "26120302", "26120901", "26121101", "26122001", "26122002", "26122003", "26122004", "26122005"]);
for (const item of publicItems) {
  const card = html.match(new RegExp('<article\\b[^>]*data-library-id="' + item.id + '"[^>]*>([\\s\\S]*?)</article>'))?.[1] ?? '';
  // Match what readers see; data-search also contains example terms and legacy titles.
  const entry = 'data-model-intro="' + item.id + '"';
  const detail = await read('library/' + item.slug + '/index.html');
  const marker = 'data-model-example="' + item.id + '"';
  if (card.includes(entry) || detail.includes(entry) || reviewedWorks.has(item.id)) {
    assert(card.includes(entry) && detail.includes(entry), item.id + ': consistent model entry');
    const intro = detail.indexOf(entry);
    const example = detail.indexOf(marker);
    if (reviewedWorks.has(item.id)) assert(example > intro, item.id + ': missing comparison');
    if (example !== -1) {
      assert(intro < example, item.id + ': relation precedes example');
      const start = detail.lastIndexOf('<details', example);
      assert(start > intro && !/\bopen\b/.test(detail.slice(start, detail.indexOf('>', example))), item.id + ': example is optional');
      for (const name of ['data-example-mapping', 'data-example-limit']) {
        assert(detail.indexOf(name, example) > example, item.id + ': ' + name);
      }
    }
    if (['26120901','26122002','26122004'].includes(item.id)) {
      const opt = detail.indexOf('id="example-guide"');
      assert(opt > intro && opt < detail.indexOf('id="reading-diagram"'), item.id + ': opt-in example reader');
    }
  }
  if (item.published_at) assert(card.includes('datetime="' + item.published_at + '"'), item.id + ': public card shows first publication');
  if (item.republished_at && item.republished_at !== item.published_at) {
    assert(card.includes('datetime="' + item.republished_at + '"'), item.id + ': card shows republication');
  } else {
    assert(!card.includes('掲載更新日'), item.id + ': first publication is shown only once');
  }
}
for (const item of publicItems) assert.match(html, new RegExp(`data-library-id="${item.id}"[^>]*data-search="${item.id} `), `${item.id}: visible ID is searchable`);
if (publicItems.some(item => item.id === '26111901')) {
  const card = html.match(/<article\b[^>]*\bdata-library-id="26111901"[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
  const thumbnail = card.match(/<svg\b[^>]*>([\s\S]*?)<\/svg>/)?.[1] ?? '';
  assert.match(thumbnail, /<line\b/, 'causality atlas thumbnail renders frame-one relationships');
  assert.match(thumbnail, /<circle\b/, 'causality atlas thumbnail renders frame-one points');
}
const timeAtlas = publicItems.find(item => item.id === '26120301');
if (timeAtlas) {
  const card = html.match(/<article\b[^>]*\bdata-library-id="26120301"[^>]*>([\s\S]*?)<\/article>/)?.[1] ?? '';
  const model = JSON.parse(await read(timeAtlas.model_url.slice(1)));
  const openingPolylines = model.lines.filter(({ appearance }) =>
    appearance.line_type === 'polyline' && appearance.frames.includes(0) && appearance.geometry.polyline_points.length > 2);
  const drawn = [...card.matchAll(/<polyline\b[^>]*\bpoints="([^"]+)"/g)].map(match => match[1].trim().split(/\s+/).length);
  assert.deepEqual(drawn, openingPolylines.map(line => line.appearance.geometry.polyline_points.length),
    'time atlas card preserves opening-frame bends');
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
const elements = Object.fromEntries(['library-controls', 'library-pager', 'search', 'sort', 'prev', 'next', 'page-info', 'library-empty', 'clear-search'].map((id) => [id, {
  value: id === 'sort' ? 'new' : '', hidden: true, listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; },
  focus() { this.focused = true; },
}]));
const grid = { children: [...cards], listeners: {}, addEventListener(type, fn) { this.listeners[type] = fn; }, querySelectorAll(selector) { return selector === '[data-library-id]' ? cards : []; }, appendChild(card) { this.children.splice(this.children.indexOf(card), 1); this.children.push(card); } };
elements.cards = grid;
const browser = {
  location: new URL('https://3dsl.jp/library/?test=1'), scrollY: 0, listeners: {},
  history: { state: null, replaceState(_state, _title, url) { browser.location = new URL(url); } },
  addEventListener(type, fn) { this.listeners[type] = fn; },
  scrollTo(_x, y) { this.scrollY = y; },
};
function loadList() {
  vm.runInNewContext(script, { document: { getElementById: (id) => elements[id] }, window: browser, URL });
  browser.listeners.pageshow();
}
loadList();
const visible = () => grid.children.filter((card) => !card.hidden);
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
assert.equal(elements['clear-search'].hidden, false);
elements['clear-search'].listeners.click(); assert.equal(elements.search.value, ''); assert.equal(visible().length, 20); assert.equal(elements.search.focused, true); assert.equal(elements['clear-search'].hidden, true); assert.equal(elements.next.hidden, false); assert.equal(elements.sort.value, 'new');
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
loadList();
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
          assert.equal(await evaluate(`document.getElementById('prev').hidden && document.getElementById('next').hidden`), true);
          await clear();
          assert.equal(await evaluate(`document.querySelectorAll('[data-library-id]:not([hidden])').length`), Math.min(20,publicItems.length));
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
    await libraryFixture.check({cmd, evaluate, origin});
  } finally {
    ws?.close(); proc.kill('SIGTERM'); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

await import("./meal-mobile.mjs");
