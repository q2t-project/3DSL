// Prerender only the host. Never remove or corrupt the site's synced library.
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'astro';
import { build as bundle } from 'esbuild';
import { serveBuild, waitFor, withBrowser } from './site-browser.mjs';

const site = fileURLToPath(new URL('../../', import.meta.url));
const root = await mkdtemp(join(site, '.viewer-test-'));
const model = '/_data/library/26122005/model.3dss.json';
const indexFor = model_url => JSON.stringify({ items: [{ slug: '26122005', model_url }] });
const index = indexFor(model);
const meta = { document_uuid: 'f004ef45-09cd-4c57-9d70-d465378105c4', revised_at: '2026-01-01T00:00:00Z' };
const validDoc = JSON.stringify({ document_meta: meta });
const cases = [
  ['missing-index'], ['broken-index', '{'], ['invalid-index', '{}'],
  ['null-item', '{"items":[null]}'], ['unlisted', '{"items":[]}'],
  ['missing-path', indexFor(undefined)], ['nonstring-path', indexFor(123)],
  ['network-path', indexFor('//example.invalid/model.json')],
  ['relative-path', indexFor('_data/library/26122005/model.3dss.json'), validDoc],
  ['outside-public', indexFor('/../outside.json')],
  ['query-path', indexFor(model + '?bad=1'), validDoc],
  ['missing-model', index], ['broken-model', index, '{'],
  ['null-model', index, 'null'], ['missing-meta', index, '{}'],
  ['incomplete', index, JSON.stringify({ document_meta: { document_uuid: meta.document_uuid } })],
  ['bad-uuid', index, JSON.stringify({ document_meta: { ...meta, document_uuid: '' } })],
  ['bad-revision', index, JSON.stringify({ document_meta: { ...meta, revised_at: 'invalid' } })],
  ['valid', index, validDoc],
];
const fixtures = new Map();
try {
  for (const file of ['src/pages/app/viewer.astro', 'src/lib/libraryIndex.ts', 'config/viewer-fallback.mjs']) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await copyFile(join(site, file), join(root, file));
  }
  const library = join(root, 'public/_data/library');
  // In the traversal case, otherwise usable metadata exists outside public/.
  await writeFile(join(root, 'outside.json'), validDoc);
  for (const [name, items, doc] of cases) {
    await rm(library, { recursive: true, force: true });
    await mkdir(dirname(join(root, 'public', model)), { recursive: true });
    if (items) await writeFile(join(library, 'library_index.json'), items);
    if (doc) await writeFile(join(root, 'public', model), doc);
    await build({ root, configFile: false, logLevel: 'silent', build: { inlineStylesheets: 'always' } });
    const html = await readFile(join(root, 'dist/app/viewer/index.html'), 'utf8');
    assert.match(html, /id="app-viewer-iframe"/, name);
    assert.match(html, /id="app-viewer-open-file"/, name);
    if (name === 'valid') {
      assert(html.includes('data-industry-path="' + model + '"'), name);
      assert(html.includes('data-industry-uuid="' + meta.document_uuid + '"'), name);
      assert(html.includes('data-industry-revision="' + meta.revised_at + '"'), name);
    } else assert.doesNotMatch(html, /data-industry-(path|uuid|revision)=/, name);
    assert.equal(html.includes('data-industry-warning='), !['valid', 'unlisted'].includes(name), name);
    fixtures.set('/' + name + '.html', Buffer.from(html));
  }
} finally {
  await rm(root, { recursive: true, force: true });
}

console.log('[check:viewer-optional-camera] prerender: ' + cases.length + '/' + cases.length + ' PASS');

// Observe the real host at the iframe boundary, without starting WebGL.
const reader = '/preview-reconstruction/contract_viewer/reader.html';
fixtures.set(reader, '<script>onmessage = e => window.received = e.data</script>');
const guard = await bundle({ entryPoints: [join(site, '../reconstruction/ssot/shared/localFile.js')],
  bundle: true, format: 'esm', write: false });
fixtures.set('/preview-reconstruction/shared/localFile.js', guard.outputFiles[0].contents);
const server = await serveBuild(fixtures);
try {
  await withBrowser(async ({ cmd, evaluate }) => {
    const frame = 'document.getElementById("app-viewer-iframe")';
    // CDP may temporarily destroy the execution context during a navigation.
    // Retry only these known transitional errors, within the existing deadline.
    async function waitForNavigation(read, label) {
      return waitFor(async () => {
        try { return await read(); }
        catch (error) {
          if (/^Runtime\.evaluate: (?:Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id)\.?$/.test(error?.message)) return false;
          throw error;
        }
      }, label);
    }
    async function open(name, query = '?model=' + model) {
      const url = server.origin + '/' + name + '.html' + query;
      await cmd('Page.navigate', { url });
      const src = await waitForNavigation(() => evaluate(`location.href === ${JSON.stringify(url)} &&
        document.readyState === 'complete' && ${frame}?.src`), url);
      const inner = new URL(src);
      assert.equal(inner.pathname, reader);
      return inner;
    }
    const normal = await open('valid');
    const view = JSON.parse(decodeURIComponent(normal.hash.split('#atlas-v1=')[1]));
    assert.equal(view.work, server.origin + model);
    assert.equal(view.document, meta.document_uuid);
    assert.equal(view.revision, meta.revised_at);
    assert.equal(view.frame, 1);
    assert.equal(view.camera.distance, 910);
    assert.deepEqual(view.camera.target, { x: 105, y: 95, z: 206 });
    const shared = '#atlas-v1=' + encodeURIComponent(JSON.stringify({
      ...view, camera: { ...view.camera, distance: 1170 }
    }));
    for (const name of ['valid', 'missing-index', 'broken-model']) {
      const other = await open(name, '?model=/other.json');
      assert.equal(other.searchParams.get('model'), server.origin + '/other.json');
      assert.equal(other.hash, '');
      assert.equal((await open(name, '?model=' + model + shared)).hash, shared);
    }
    for (const key of ['frame', 'focus', 'select', 'route', 't', 'token']) {
      assert.equal((await open('valid', '?model=' + model + '&' + key + '=1')).hash, '', key);
    }
    for (const [name] of cases.filter(([name]) => name !== 'valid')) {
      const inner = await open(name);
      assert.equal(inner.hash, '', name);
      assert.equal(inner.searchParams.get('model'), server.origin + model, name);
    }
    for (const key of ['open', 'scene', 'work', 'src']) {
      const inner = await open('missing-index', '?' + key + '=/other.json');
      assert.equal(inner.searchParams.get(key), server.origin + '/other.json', key);
      if (key === 'open') assert.equal(inner.searchParams.get('model'), server.origin + '/other.json');
      assert.equal(inner.hash, '', key);
    }
    const handoffQuery = '?handoff=opaque&model=/other.json';
    await cmd('Page.navigate', { url: server.origin + '/missing-index.html' + handoffQuery });
    await waitForNavigation(() => evaluate('location.pathname === ' + JSON.stringify(reader) +
      ' && location.search === ' + JSON.stringify(handoffQuery)), 'direct Modeler handoff');

    await open('missing-index', '');
    assert.match(await evaluate('document.getElementById("app-viewer-toast").textContent'), /初期視点/);
    await evaluate(`{
      document.getElementById('app-viewer-open-url').value = '/other.json';
      document.getElementById('app-viewer-open-url-btn').click();
    }`);
    await waitFor(() => evaluate(`new URL(${frame}.src).searchParams.get('model') === ${JSON.stringify(server.origin + '/other.json')}`), 'URL open controls');
    await open('broken-model', '');
    await evaluate(`{
      const input = document.getElementById('app-viewer-open-file');
      const data = new DataTransfer();
      data.items.add(new File(['{"points":[]}'], 'local.json'));
      input.files = data.files;
      input.dispatchEvent(new Event('change'));
    }`);
    const message = await waitFor(() => evaluate(frame + '.contentWindow.received'), 'local document');
    assert.deepEqual(message, { type: '3dsl.viewer.loadDocument', label: 'local.json', document3dss: { points: [] } });
  });
} finally {
  await server.close();
}
console.log('[check:viewer-optional-camera] browser iframe boundary: PASS (not WebGL or Android hardware)');
