import assert from 'node:assert/strict';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import { supportsReadingState } from '../../src/lib/readerState.ts';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const dist = path.join(site, 'dist');
const read = (file) => readFile(path.join(dist, file), 'utf8');
const index = JSON.parse(await read('_data/library/library_index.json'));
const listHtml = await read('library/index.html');
const topHtml = await read('index.html');
const gallery = [...topHtml.matchAll(/<a\b[^>]*id="topic-([0-9]+)"[^>]*>[\s\S]*?<\/a>/g)];
const publicIds = new Set(index.items.filter(item => !item.hidden).map(item => item.id));
assert.deepEqual(gallery.map(([,id])=>id).sort(), [...publicIds].sort(), 'one thumbnail per published work');
for(const [card,id] of gallery){
  assert(card.includes('href="/library/'+id+'/"'), id+': direct link');
  assert(card.includes('<svg') && card.includes('<text '), id+': static labeled preview');
}
assert(topHtml.includes('href="/library/"'), 'home links to the complete published list');
await import('./home-presentation.mjs');
const sitemap = await read('sitemap.xml').catch(() => ''); // Preview may omit it.
await import('./search-indexing.mjs');
const leadSection = topHtml.match(/<section\b[^>]*aria-labelledby="feature"[\s\S]*?<\/section>/)?.[0] ?? '';
const featured = [...leadSection.matchAll(/href="\/library\/([^"/?#]+)\/?"/g)].map(match => match[1]);

// Check generated reader links, not just whether a compatibility URL responds.
const viewerPath = '/app/viewer/';
const siteOrigin = 'https://3dsl.jp';

// Check the actual Docs and every company-law download format that embeds the model.
{
  const standard = await read('docs/library/html-presentation-standard/index.html');
  assert(standard.includes('広告と作品の閲覧'));
  assert(!standard.includes('広告設置ガイドライン（内部規定）'));

  function annotations(model) {
    return [
      model.document_meta.creator_memo,
      ...['points', 'lines'].map(key => Object.fromEntries(
        model[key].map(({ meta }) => [meta.uuid, meta.creator_memo])
      )),
    ];
  }

  const model = JSON.parse(await read('_data/library/26120302/model.3dss.json'));
  const publicAnnotations = annotations(model);
  assert(model.document_meta.creator_memo.includes('数値は相対順序で暦日ではない'));
  assert(!JSON.stringify(publicAnnotations).includes('詳細図対応：'));
  assert(!JSON.stringify(publicAnnotations).includes('全8編の代表線を原本の両端とともに照合'));
  for (const file of [
    'read/index.html',
    'atlas.bin',
    'Company_Law_1_38_0.html', // Fixed compatibility URL.
  ]) {
    const html = await read('library/26120302/' + file);
    const embedded = /<script id="model" type="application\/json">([^<]+)<\/script>/.exec(html);
    assert(embedded, file + ': embedded company-law model exists');
    assert(!/中間レビューと次の工程|75\.0 \/ 100|解像度114|各章の代表問を0～3点で評価|構造検証から公開判断まで/.test(html),
      file + ': internal production scores are excluded');
    assert(html.includes('編・章から図を探す') && html.includes('全8編の節別の見取り図'),
      file + ': reading links by chapter are retained');
    assert.deepEqual(annotations(JSON.parse(embedded[1])), publicAnnotations, file + ': reader annotations match public 3DSS');
    assert.equal(html.includes('id="find37-privacy"'), file === 'read/index.html', file + ': hosted bookmark notice stays out of fixed downloads');
    if (file === 'read/index.html') assert.match(html, /<textarea\b[^>]*id="find37-note"[^>]*aria-describedby="find37-privacy"[^>]*>/,
      'company-law memo has the adjacent hosted bookmark disclosure');
  }
  console.log('[check:public-content] PASS Docs and company-law reader annotations across 3DSS, HTML and BIN');
}

// Inspect the delivered HTML and PNG, including Preview builds without a sitemap.
// This proves metadata availability, not how a social platform caches/renders it.
{
  const image = JSON.parse(await read('assets/social/image.json'));
  assert.match(image.path, /^\/assets\/social\/3dsl\.[a-f0-9]{16}\.png$/);
  assert.equal(image.url, siteOrigin + image.path);
  const png = await readFile(path.join(dist, image.path.slice(1)));
  const digest = createHash('sha256').update(png).digest('hex');
  assert.equal(digest, image.sha256, 'social image bytes match manifest');
  assert(image.path.includes(digest.slice(0, 16)), 'social image URL changes with its content');
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.equal(image.width, 1200);
  assert.equal(image.height, 630);
  assert.equal(image.type, 'image/png');
  assert(image.alt?.trim(), 'social image has descriptive alternative text');
  assert.equal(image.sourceLogoSha256, createHash('sha256')
    .update(await readFile(path.join(site, '../viewer/ssot/assets/logo/3DSL.svg'))).digest('hex'));
  const checked = new Set();
  for (const file of (await readdir(dist, { recursive: true })).filter(name => name.endsWith('.html'))) {
    const html = await read(file);
    if (!html.includes('property="og:title"')) continue;
    const meta = name => new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1];
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
    assert(canonical?.startsWith(siteOrigin + '/'), file + ': production canonical');
    const identity = new URL(canonical);
    assert(!identity.search && !identity.hash, file + ': canonical excludes query/fragment');
    assert.equal(meta('og:url'), canonical, file + ': shared URL matches canonical');
    assert.equal(meta('og:title'), /<title>([\s\S]*?)<\/title>/.exec(html)?.[1], file + ': shared title');
    assert.equal(meta('og:description'), meta('description'), file + ': shared description');
    const pageImage = meta('og:image');
    assert.equal(new URL(pageImage).protocol, 'https:', file + ': absolute HTTPS image');
    assert.equal(meta('twitter:image'), pageImage, file + ': shared image');
    assert(meta('og:image:alt')?.trim(), file + ': descriptive image alt');
    assert.equal(meta('twitter:image:alt'), meta('og:image:alt'), file + ': shared image alt');
    if (pageImage === image.url) {
      assert.equal(meta('og:image:alt'), image.alt, file + ': default image alt');
      assert.equal(meta('og:image:type'), image.type, file + ': image type');
      assert.equal(meta('og:image:width'), String(image.width), file + ': image width');
      assert.equal(meta('og:image:height'), String(image.height), file + ': image height');
    }
    assert(['summary_large_image', 'summary'].includes(meta('twitter:card')), file + ': image card');
    checked.add(canonical);
  }
  for (const route of ['/', '/docs/works/knowledge-questions/', '/docs/usage/first-work/']) {
    assert(checked.has(siteOrigin + route), route + ': share metadata exists');
  }
  for (const [, loc] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) assert(checked.has(loc), loc + ': sitemap page has share metadata');
  console.log(`[check:social-metadata] PASS ${checked.size} pages: canonical/title/description, absolute image and alt; PNG 1200x630, source and content hashes. No platform preview claim.`);
}

function readerLinks(html) {
  return [...html.matchAll(/<a\b[^>]*\bhref="(\/[^"]*)"/gi)]
    .map(match => new URL(match[1].replace(/&(?:amp|#0*38|#x0*26);/gi, '&'), siteOrigin));
}
function hasWorkLink(links, model, returnTo) {
  return links.some(url => url.pathname === viewerPath && url.searchParams.get('model') === model &&
    url.searchParams.get('return') === returnTo);
}
const currentAtlasModel = "/meta-atlas/versions/2.1.0-draft.7/3DSL_WholeStructure.3dss.json";
const currentAtlasDownload = "/meta-atlas/versions/2.1.0-draft.7/3DSL_WholeStructure.bin";
const currentAtlasPage = await read('meta-atlas/index.html');
for (const html of [leadSection, currentAtlasPage]) {
  const src = html.match(/<iframe[^>]+src="([^"]+)"/)?.[1];
  assert(src, 'current atlas embeds the public reader');
  const url = new URL(src.replaceAll('&amp;', '&'), siteOrigin);
  assert.equal(url.pathname, "/preview-reconstruction/contract_viewer/reader.html");
  assert.equal(url.searchParams.get('model'), currentAtlasModel);
  assert.equal(url.searchParams.get('controls'), 'atlas');
}
assert(currentAtlasPage.includes('href="/meta-atlas/legacy-1.1.6.html"'), 'old reader remains available');
assert(currentAtlasPage.includes('href="' + currentAtlasDownload + '" download="3DSL_WholeStructure.3dss.json"'), 'current atlas offers native original download');
assert(hasWorkLink(readerLinks(currentAtlasPage), currentAtlasModel, '/meta-atlas/'), 'current atlas has full Viewer link');
assert(topHtml.includes('href="/meta-atlas/"') && topHtml.includes('href="/concept/"'), 'home links to reader and concept article');
assert(!topHtml.includes('ほかの作品'), 'retired home gallery is absent');
const metaAtlas = await read('meta-atlas/legacy-1.1.6.html');
const edition = /name="atlas-edition" content="([^"]+)"/.exec(metaAtlas)?.[1];
assert(edition?.startsWith('/meta-atlas/editions/'), 'shared annotations stay under the public reader');
assert((await read(edition.slice(1) + 'index.html')).includes('id="model-data"'), 'cited edition is published');
assert(topHtml.includes('class="ui-brand-caption">三次元構造言語'), 'Japanese name is visible under the site logo');
assert(metaAtlas.includes('data-fit="annotationExchange"'), 'meta atlas offers the annotation exchange view');
const personAsset = await readFile(path.join(site, '../../packages/3dss-content/parts/outline/v1/person_circle-head_halfellipse-body75_overlap-body-trim_u8_v1.glb'));
assert.deepEqual(await readFile(path.join(dist, 'meta-atlas/person.glb')), personAsset, 'meta atlas ships the approved person marker');

// The dedicated reader is the authored model; its download uses the public
// schema and a separate work revision. Validate the actual delivered bytes so
// a stale legacy export cannot pass simply because its URL still exists.
{
  const original = JSON.parse(metaAtlas.match(/<script type="application\/json" id="model-data">([\s\S]*?)<\/script>/)?.[1] ?? 'null');
  assert(original, 'meta atlas embeds its authored model');
  const basename = '3DSL_MetaAtlas_Viewer';
  const jsonName = basename + '.3dss.json';
  const bytes = await readFile(path.join(dist, 'meta-atlas', jsonName));
  const exported = JSON.parse(bytes);
  const meaning = model => {
    const copy = structuredClone(model);
    for (const key of ['version', 'revised_at', 'schema_uri']) delete copy.document_meta[key];
    return copy;
  };
  assert.deepEqual(meaning(exported), meaning(original), 'download preserves all authored fields, including text poses, writing modes and legend references');
  assert.deepEqual(await readFile(path.join(dist, 'meta-atlas', basename + '.bin')), bytes, 'JSON and download bytes agree');
  const archive = unzipSync(await readFile(path.join(dist, 'meta-atlas', basename + '.zip')));
  assert.deepEqual(Object.keys(archive), [jsonName], 'ZIP contains the same named JSON');
  assert.deepEqual(Buffer.from(archive[jsonName]), bytes, 'ZIP contains the exact download bytes');
  assert(metaAtlas.includes('専用HTMLの作品版 ' + original.document_meta.version), 'dedicated work revision is published');
  assert(metaAtlas.includes('datetime="' + original.document_meta.revised_at + '"'), 'dedicated revision date is retained');
  assert(metaAtlas.includes('公開Viewer用JSONの作品版 ' + exported.document_meta.version), 'download revision is identified separately');
  assert(metaAtlas.includes('datetime="' + exported.document_meta.revised_at + '"'), 'download revision date is published');
  for (const [, href] of metaAtlas.matchAll(/href="(\.\/3DSL_MetaAtlas_Viewer\.(?:bin|zip)[^"]*)"/g)) {
    assert.equal(new URL(href, siteOrigin + '/meta-atlas/').searchParams.get('v'), exported.document_meta.version, 'download links request the current work revision');
  }

  const shipped = file => pathToFileURL(path.join(dist, 'preview-reconstruction', file)).href;
  const schema = JSON.parse(await read('preview-reconstruction/schemas/3DSS.schema.json'));
  assert.equal(exported.document_meta.schema_uri, schema.$defs.validator.schema_uri.const, 'download declares the current public storage format');
  const { default: createAjv } = await import(shipped('vendor/ajv/dist/ajv.js'));
  const previousAjv = globalThis.Ajv, previousFetch = globalThis.fetch;
  try {
    globalThis.Ajv = createAjv;
    globalThis.fetch = async url => {
      assert.equal(String(url), '/preview-reconstruction/schemas/3DSS.schema.json');
      return new Response(JSON.stringify(schema));
    };
    const { createCoreControllers } = await import(shipped('modeler_app/runtime/core/coreControllers.js'));
    const { buildReadModel, validateReadModel } = await import(shipped('contract_viewer/readModel.js'));
    const validator = createCoreControllers({ emit() {} }).validator;
    const model = buildReadModel(bytes.toString('utf8'));
    await validateReadModel(model, validator);
    assert.deepEqual(model.rawSnapshot, exported, 'public reader preserves the received download');
    const currentBytes = await readFile(path.join(dist, currentAtlasModel.slice(1)));
    assert.deepEqual(await readFile(path.join(dist, currentAtlasDownload.slice(1))), currentBytes, 'current native download equals published JSON');
    const { createHash } = await import('node:crypto');
    const previousPath = 'meta-atlas/versions/2.1.0-draft.5/';
    const previousBytes = await readFile(path.join(dist, previousPath + '3DSL_WholeStructure.3dss.json'));
    assert.equal(createHash('sha256').update(previousBytes).digest('hex'), '9eefbef1609d1471fe5538e1081252e5aeba630dbd717dbcc5cb083b59c8825f', 'user-accepted original is unchanged');
    assert.deepEqual(await readFile(path.join(dist, previousPath + '3DSL_WholeStructure.bin')), previousBytes);
    assert.equal(createHash('sha256').update(await read(previousPath + 'source.txt')).digest('hex'), 'e6c5cbf5fa6498b578d9466ad9af0cb91205347c7c6a328e5651eabc2c149c95');
    const previousModel = buildReadModel(previousBytes.toString('utf8'));
    await validateReadModel(previousModel, validator);
    const previous = JSON.parse(previousBytes);
    assert.deepEqual(previousModel.rawSnapshot, previous);
    assert.equal(previous.document_meta.version, '2.1.0-draft.5');
    assert.deepEqual([previous.points.length, previous.lines.length, previous.surfaces.length], [133, 118, 3]);
    const digest = createHash('sha256').update(currentBytes).digest('hex');
    assert.equal(digest, 'ed1ba22a8d7e15a0ad46131a63cc3ec0233b8a7b02291d9fcee353a44628c40f', 'caption direction edition must match the delivered original');
    const prior6Path = 'meta-atlas/versions/2.1.0-draft.6/';
    const prior6Bytes = await readFile(path.join(dist, prior6Path + '3DSL_WholeStructure.3dss.json'));
    assert.equal(createHash('sha256').update(prior6Bytes).digest('hex'), '3b00c68053b30b52bed7e55e5bd1c65196befdfc0dc26c47e1af6dc1a7b468d0', 'previous reviewed atlas edition is unchanged');
    assert.deepEqual(await readFile(path.join(dist, prior6Path + '3DSL_WholeStructure.bin')), prior6Bytes);
    const prior6 = JSON.parse(prior6Bytes);
    const note = await read('meta-atlas/source.txt');
    assert.equal(note, await read(path.posix.dirname(currentAtlasModel.slice(1)) + '/source.txt'));
    assert(note.includes(digest) && note.includes(siteOrigin + currentAtlasModel));
    const current = buildReadModel(currentBytes.toString('utf8'));
    await validateReadModel(current, validator);
    const currentScene = JSON.parse(currentBytes);
    assert.equal(currentScene.document_meta.version, '2.1.0-draft.7');
    const info = currentScene.document_meta;
    assert.equal(info.document_uuid, previous.document_meta.document_uuid);
    assert.equal(info.created_at, previous.document_meta.created_at);
    assert(currentAtlasPage.includes('datetime="' + info.revised_at + '"'));
    assert(note.includes(info.version) && note.includes(info.revised_at));
    assert.deepEqual([currentScene.points.length, currentScene.lines.length, currentScene.surfaces.length], [157, 142, 3]);
    assert.deepEqual(currentScene.surfaces, previous.surfaces);
    for (const kind of ['points', 'lines']) {
      const entries = new Map(prior6[kind].map(e => [e.meta.uuid, e]));
      for (const entry of previous[kind]) assert.deepEqual(entries.get(entry.meta.uuid), entry);
    }
    const retained = structuredClone(currentScene);
    retained.document_meta = prior6.document_meta;
    let changes = 0;
    for (let i = 0; i < retained.lines.length; i++) {
      const p = retained.lines[i].appearance.caption_text.pose;
      const old = prior6.lines[i].appearance.caption_text.pose.up;
      assert.deepEqual(p.up, old.map(v => v === 0 ? 0 : -v), 'only the caption head sign changes');
      p.up = old;
      changes++;
    }
    assert.equal(changes, 142);
    assert.deepEqual(retained, prior6, 'all semantic and geometry data are kept');
    const limits = currentScene.comparisons.find(c => c.label === '表現の限界');
    assert.deepEqual(limits.cases.map(c => c.label), ['対象', '体験', '座標', '空間化', '静態化', '自己言及']);
    for (const item of limits.cases) {
      assert(currentAtlasPage.includes('<dt>' + item.label + '</dt>'));
      const ids = new Set(item.element_refs);
      const point = currentScene.points.find(p => ids.has(p.meta.uuid) && p.signification.name.startsWith(item.label + '｜'));
      assert(point && currentAtlasPage.includes('図の点「' + point.appearance.marker.text.content + '」'));
      const route = currentScene.lines.filter(line => ids.has(line.meta.uuid));
      assert.equal(route.length, 4);
      assert(route.every(({appearance: a}) => ids.has(a.end_a.ref) && ids.has(a.end_b.ref)));
    }
    assert.deepEqual(current.rawSnapshot, currentScene, 'current reader preserves the authored model');
    const incompatible = structuredClone(exported);
    incompatible.document_meta.schema_uri = 'https://3dsl.jp/schemas/release/v1.1.4/3DSS.schema.json#v1.1.4';
    await assert.rejects(validateReadModel(buildReadModel(incompatible), validator), /形式検査/, 'public reader still rejects an unsupported schema');
  } finally {
    if (previousAjv === undefined) delete globalThis.Ajv; else globalThis.Ajv = previousAjv;
    globalThis.fetch = previousFetch;
  }
  console.log('[check:meta-atlas-download] PASS authored fields, JSON/BIN/ZIP equality and the shipped public reader validator; incompatible schema still rejected.');
}

const listLinks = readerLinks(listHtml);
// Historical records are held outside the public repository and distribution.
const retiredHistoricalIds = ['26010501', '26012001', '26012101', '26012301', '26012801', '26020401'];
// Kept sources may return to library/ when the author resumes publication.
const heldDir = path.resolve(site, '../../packages/3dss-content/on-hold');
const heldIds = existsSync(heldDir) ? await readdir(heldDir) : [];
const offSiteIds = [...new Set(['26010502', '26010801', '26012201', ...retiredHistoricalIds, ...heldIds.filter(id => /^\d{8}$/.test(id))])];
for (const id of retiredHistoricalIds) {
  for (const root of [path.resolve(site, '../../packages/3dss-content/library'), heldDir, path.join(site, 'public/_data/library')]) {
    await assert.rejects(stat(path.join(root, id)), { code: 'ENOENT' }, `${root}/${id}: retired record in publication source`);
  }
}
for (const id of offSiteIds) {
  assert(!sitemap.includes(`/library/${id}/`), `${id}: off-site work in sitemap`);
  assert(!index.items.some(item => item.id === id), `${id}: off-site work in index`);
  for (const root of ['_data/library', '3dss/library', 'library']) {
    await assert.rejects(stat(path.join(dist, root, id)), { code: 'ENOENT' },
      `${root}/${id}: off-site work in distribution`);
  }
}

await assert.rejects(stat(path.join(dist, '__atlas_ci__')), {code:'ENOENT'}, 'Atlas stage test harness must not be deployed');
await assert.rejects(stat(path.join(dist, '_data/library/99123101')), {code:'ENOENT'}, 'Synthetic test work must not be deployed');

const handednessRoute = '/docs/examples/handedness/';
const authorGuide = await read('docs/usage/author-3dss/index.html');
assert.match(authorGuide, /<iframe\b(?=[^>]*\bsrc="\/docs\/examples\/handedness\/")(?=[^>]*\btitle="[^"]+")[^>]*>/,
  'the author guide embeds the titled handedness example');
assert(readerLinks(authorGuide).some(url => url.pathname === handednessRoute),
  'the author guide offers standalone reading');
const handednessDir = handednessRoute.slice(1);
const handednessHtml = await read(handednessDir + 'index.html');
assert.match(handednessHtml, /<script type="module" src="\.\/scene\.js"/, 'the handedness example loads the scene');
assert.doesNotMatch(handednessHtml, /google-adsense-account|data-3dsl-ad-slot|googlesyndication\.com/,
  'the handedness example has no advertiser markup');
const handednessScene = await read(handednessDir + 'scene.js');
for (const hand of ['left', 'right']) {
  const asset = `assets/handedness/${hand}-hand.glb`;
  assert(handednessScene.includes('/' + asset), `${hand}: the scene references the published hand`);
  assert.deepEqual(await readFile(path.join(dist, asset)),
    await readFile(path.resolve(site, '../../packages/docs/assets/handedness', `${hand}-hand.glb`)),
    `${hand}: the published hand matches the current guide asset source`);
}

const retiredGuide = '/docs/works/structure-classification';
await assert.rejects(stat(path.join(dist, retiredGuide.slice(1))), { code: 'ENOENT' }, 'retired guide in distribution');
assert(!sitemap.includes(retiredGuide), 'retired guide in sitemap');
const notFound = await read('404.html');
assert(notFound.includes('<meta name="robots" content="noindex"'), '404 is excluded from search');
assert(notFound.includes('ページが見つからなかった') && notFound.includes('href="/library"') && notFound.includes('href="/"'),
  '404 retains the public recovery links');
const functionRoutes = JSON.parse(await read('_routes.json'));
assert.deepEqual(functionRoutes, {
  version: 1, include: [retiredGuide, retiredGuide + '/'], exclude: [],
}, 'only the two retired guide URLs invoke Functions');
const { onRequest: retiredGuideResponse } = await import('../../functions/docs/works/structure-classification.js');
for (const method of ['GET', 'HEAD']) {
  const response = retiredGuideResponse({ request: new Request(siteOrigin + retiredGuide + '/', { method }) });
  assert.equal(response.status, 410, 'retired guide is gone');
  assert.equal(response.headers.get('Cache-Control'), 'no-store', 'retired guide cannot be cached');
  assert.equal(response.headers.get('X-Robots-Tag'), 'noindex');
  assert.equal((await response.text()).includes('公開終了'), method === 'GET', 'HEAD has no response body');
}

for (const file of ['index.html', 'concept/index.html', 'docs/index.html', 'library/index.html',
  'docs/usage/read-a-work/index.html', 'faq/content-authorship/index.html']) {
  const links = readerLinks(await read(file));
  assert(!links.some(url => url.pathname.replace(/\/$/, '') === retiredGuide ||
    offSiteIds.some(id => url.href.includes(id))), `${file}: link to an off-site work or guide`);
}
const academicAtlas = index.items.find(item => item.slug === "26112201" && item.page?.guided === true && !item.hidden);
if (!academicAtlas) {
  for (const route of ["read", "explore"]) {
    await assert.rejects(stat(path.join(dist, "library", "26112201", route, "index.html")), { code: "ENOENT" },
      "draft or hidden academic atlas has no direct reader route");
  }
}
// Static delivery checks complement the native save/restore browser tests.
for (const file of ['policy/index.html', 'faq/privacy-and-contact/index.html']) {
  const html = await read(file);
  for (const term of ['因果・化学工学・学問体系・時間・会社法', '作品ごとに1件', '上書き', '検索語', '絞り込み条件',
    '探索メモ', '保存した続きから開く', '共用端末', '保存を削除', '同期']) {
    assert(html.includes(term), file + ': reading-state disclosure includes ' + term);
  }
  if (file.startsWith('policy/')) assert.match(html, /id="reading-state"/, 'the policy disclosure has its own addressable section');
  else assert(html.includes('href="/policy/#reading-state"'), 'FAQ points to the relevant policy section');
}
for (const item of index.items) {
  const detail = await read(`library/${item.slug}/index.html`);
  const readingNotice = detail.match(/<section\b[^>]*id="reading-state"[^>]*>[\s\S]*?<\/section>/)?.[0];
  assert.equal(!!readingNotice, supportsReadingState(item.id) && item.page?.guided === true &&
    (item.slug !== '26112201' || !!academicAtlas), item.id + ': bookmark disclosure matches supported reader');
  if (readingNotice) {
    for (const term of ['作品ごとに1件', '上書き', '共用端末', '保存を削除', 'ページを閉じてください', '引き継がれません']) {
      assert(readingNotice.includes(term), item.id + ': bookmark disclosure includes ' + term);
    }
    assert(readingNotice.includes('href="/policy/#reading-state"'), item.id + ': relevant policy link');
    assert.equal(readingNotice.includes('検索語'), ['26120301', '26120302'].includes(item.id), item.id + ': search disclosure scope');
    assert.equal(readingNotice.includes('探索メモ'), item.id === '26120302', item.id + ': memo disclosure scope');
    const description = readingNotice.match(/<button\b[^>]*id="reading-state-save"[^>]*aria-describedby="([^"]+)"[^>]*>/)?.[1]?.split(' ');
    assert.deepEqual(description, ['reading-state-scope', ...(['26120301', '26120302'].includes(item.id) ? ['reading-state-extra'] : []),
      'reading-state-privacy'], item.id + ': save control exposes the applicable disclosure');
    assert(description.every(id => readingNotice.includes('id="' + id + '"')), item.id + ': description targets exist');
  }
  if (item.page?.guided === true && (item.slug !== '26112201' || academicAtlas)) {
    const route = '/library/' + item.slug + '/read/';
    assert(new RegExp('<iframe\\b[^>]*\\bsrc="' + route + '"').test(detail), item.id + ': guided work embeds reviewed reader');
    const full = item === academicAtlas ? '/library/26112201/explore/' : route;
    assert(detail.includes('href="' + full + '"'), item.id + ': reader opens at full size');
    assert(detail.includes('href="' + item.model_url + '" download='), item.id + ': native download');
    const reader = await read(route.slice(1) + 'index.html');
    assert(reader.includes('<script') && reader.includes(item.title), item.id + ': standalone reader is built');
    if (['26121101', '26122003', '26122004', '26122005'].includes(item.slug)) {
      const navigation = reader.match(/<div id="reader-return"[^>]*>([\s\S]*?)<\/div>/)?.[1];
      assert(navigation?.includes('href="/library/' + item.slug + '/"') && navigation.includes('href="/library/"'),
        item.id + ': hosted reader can return to the work or the list');
      assert(!(await read('library/' + item.slug + '/atlas.bin')).includes('id="reader-return"'),
        item.id + ': hosted navigation stays out of the standalone download');
    }
    if (item === academicAtlas) {
      assert(!reader.includes('google-adsense-account') && !reader.includes('data-3dsl-ad-slot') &&
        !reader.includes('googlesyndication.com'), 'raw academic reader has no advertiser markup');
      assert(detail.includes('id="work-model-original"'), 'academic reader can link to the native model');
      const explored = await read(full.slice(1) + 'index.html');
      assert(explored.includes('src="' + route + '"'), 'expanded academic page embeds the same reader');
      assert.match(explored, /<meta name="robots" content="noindex"/, 'expanded reading is noindex');
      assert(explored.includes('<link rel="canonical" href="https://3dsl.jp/library/26112201/"'), 'expanded reading canonicalizes to the work');
      assert(explored.includes('href="/library/26112201/#atlas-model"'), 'expanded reading can return to the model on the work page');
      assert(!sitemap.includes(full) && !sitemap.includes(route), 'only the academic work page is listed in sitemap');
      for (const html of [detail, explored]) {
        const eligible = html.includes('data-3dsl-adsense-eligible="1"');
        const slots = [...html.matchAll(/<template[^>]*\bdata-3dsl-ad-slot\b/g)];
        assert.equal(slots.length, eligible ? 1 : 0, 'academic page serves at most one configured slot');
        assert(!eligible || item.page.ads?.includes("guided_reader"), 'manual academic ad requires a work-level opt-in');
        const interpretation = html.search(/<p\b[^>]*\bdata-academic-atlas-interpretation\b/);
        const ad = html.search(/<aside\b[^>]*\bdata-academic-atlas-ad\b/);
        assert(interpretation > -1 && (!eligible || ad > interpretation), 'academic text follows the model and precedes the ad on mobile');
      }
    }
  } else {
    const frame = /<iframe[^>]+src="(\/viewer\/peek\.html\?[^"]+)"/.exec(detail);
    assert(frame, item.id + ': interactive work page');
    const params = new URL(frame[1].replaceAll('&amp;', '&'), siteOrigin).searchParams;
    assert.equal(params.get('model'), item.model_url);
    assert.equal(params.get('controls'), 'atlas');
  }
  assert(await stat(path.join(dist, item.model_url.replace(/^\//, ''))), `${item.id}: model preserved`);
  assert.equal(new URL(item.viewer_url, siteOrigin).pathname, viewerPath, `${item.id}: canonical catalog URL`);
  assert(hasWorkLink(readerLinks(detail), item.model_url, `/library/${item.slug}/`), `${item.id}: detail opens its work and retains return path`);
  // Resolve the actual generated links so a renamed image/attachment cannot
  // silently ship a 404 in a work description.
  for (const m of detail.matchAll(/(?:href|src)="(\/_data\/library\/[^"?#]+)"/g)) {
    const pathname = path.posix.normalize(decodeURIComponent(new URL(m[1].replaceAll('&amp;', '&'), siteOrigin).pathname));
    if (!pathname.startsWith(`${item.data_dir}/assets/`) && !pathname.startsWith(`${item.data_dir}/attachments/`)) continue;
    assert((await stat(path.join(dist, pathname))).isFile(), `${item.id}: missing file ${pathname}`);
  }
  if (item.hidden === true) {
    assert(!listHtml.includes(`data-library-id="${item.id}"`), `${item.id}: hidden from public list`);
    assert(!featured.includes(item.slug), `${item.id}: hidden from featured links`);
    assert(!sitemap.includes(`/library/${item.slug}/`), `${item.id}: hidden from sitemap`);
    assert(/<meta\b[^>]*name="robots"[^>]*content="noindex"/.test(detail), `${item.id}: noindex`);
    assert(detail.includes('data-3dsl-adsense-eligible="0"'), `${item.id}: no advertising`);
  } else {
    assert(listHtml.includes(`data-library-id="${item.id}"`), `${item.id}: present in public list`);
    assert(hasWorkLink(listLinks, item.model_url, '/library/'), `${item.id}: list opens its work and retains return path`);
  }
}
for (const slug of featured) {
  const item = index.items.find((entry) => entry.slug === slug);
  assert(item && !item.hidden && item.recommended === true, `${slug}: explicit featured choice`);
}

// Existing Markdown bookmarks and copyable CLI flags survive renderer changes.
for (const route of ['docs/ops/devops_site', 'policy/ssot_policy', 'faq/content-authorship']) {
  assert((await stat(path.join(dist, route, 'index.html'))).isFile(), `${route}: published Markdown route`);
}
assert((await read('docs/library/ops-cheatsheet/index.html')).includes('npm --prefix apps/site run check:library'),
  'published shell commands retain literal flags');

const guideRoute = '/docs/usage/create-save-read';
const guide = await read(`${guideRoute.slice(1)}/index.html`);
assert(guide.includes('作る・保存する・開き直す'), 'usage guide is generated');
for (const file of ['docs/index.html', 'preview-reconstruction/index.html', 'preview-reconstruction/OPEN_MODELS.html']) {
  assert((await read(file)).includes(`href="${guideRoute}"`), `${file}: guide entry`);
}
const policy = await read('policy/content-usage/index.html');
assert(policy.includes('id="causality-atlas"'), 'individual atlas terms anchor is generated');
assert(policy.includes('id="practice-samples"'), 'sample terms anchor is generated');
// The six reader guides are public search entries. Fail if frontmatter is
// missing and the Docs template silently falls back to its internal label.
const representative = '/docs/works/knowledge-questions/';
const summaries = new Set();
for (const route of [representative, '/docs/overview/what-is-3dsl/', '/docs/overview/what-is-3dss/',
  '/docs/usage/create-save-read/', '/docs/usage/read-a-work/', '/docs/usage/first-work/']) {
  const page = await read(route.slice(1) + 'index.html');
  const summary = /<meta name="description" content="([^"]+)"/.exec(page)?.[1];
  assert(summary && !summary.includes('SSOT: packages/docs') && !summaries.has(summary), route + ': unique reader summary');
  assert(page.includes(`<meta property="og:description" content="${summary}"`), route + ': share summary');
  assert(page.includes(`<link rel="canonical" href="${siteOrigin + route}"`), route + ': canonical');
  if (sitemap) assert(sitemap.includes(`<loc>${siteOrigin + route}</loc>`), route + ': sitemap');
  summaries.add(summary);
}
for (const file of ['index.html', 'docs/index.html', 'concept/index.html', 'library/index.html',
  'docs/usage/read-a-work/index.html', 'docs/usage/first-work/index.html',
  'preview-reconstruction/index.html', 'preview-reconstruction/OPEN_MODELS.html']) {
  const entryLinks = readerLinks(await read(file)).filter(link => link.pathname.replace(/\/$/, '') === representative.slice(0,-1));
  assert(entryLinks.length && entryLinks.every(link => link.pathname === representative), file + ': direct link to the representative guide');
}
const firstWorkRoute = '/docs/usage/first-work';
const firstWork = await read(`${firstWorkRoute.slice(1)}/index.html`);
for (const file of ['index.html', 'canonical/index.html', 'preview-reconstruction/index.html', 'preview-reconstruction/OPEN_MODELS.html',
  'docs/usage/create-save-read/index.html', 'docs/usage/first-work/index.html',
  'docs/works/knowledge-questions/index.html']) {
  const page = await read(file);
  const links = readerLinks(page);
  assert(links.some(link => link.pathname === viewerPath), `${file}: canonical Viewer entry`);
  assert(!links.some(link => /^\/(?:preview-reconstruction\/)?(?:contract_viewer|viewer)(?:\/(?:index\.html)?)?$/.test(link.pathname)),
    `${file}: no link to an alternate Viewer`);
  assert(!/従来版Viewer|再構築版Viewer|従来画面で同じ図/.test(page), `${file}: one reader-facing Viewer`);
  for (const link of links.filter(link => link.pathname === viewerPath && link.searchParams.has('model'))) {
    const model = link.searchParams.get('model');
    assert(model.startsWith('/') && (await stat(path.join(dist, model))).isFile(), `${file}: linked work exists (${model})`);
  }
}
for (const file of ['index.html', 'docs/index.html', 'docs/usage/create-save-read/index.html', 'docs/works/knowledge-questions/index.html', 'preview-reconstruction/index.html', 'preview-reconstruction/OPEN_MODELS.html']) {
  assert((await read(file)).includes(`href="${firstWorkRoute}"`), `${file}: first-work entry`);
}
const tutorialModel = 'preview-reconstruction/models/first_work.3dsl-work.json';
assert(policy.includes('first_work.3dsl-work.json'), 'tutorial is covered by sample terms');
assert.equal(await read(tutorialModel), await readFile(path.join(site, '../../apps/reconstruction/ssot/models/first_work.3dsl-work.json'), 'utf8'), 'tutorial distribution matches its source');
// Compare the published lesson with the controls and the work readers actually get.
{
  const modeler = await read('preview-reconstruction/modeler_app/index.html');
  const authoring = await read('docs/usage/author-3dss/index.html');
  for (const action of ['new', 'new-scene']) {
    const label = modeler.match(new RegExp(`<button\\b[^>]*data-action="${action}"[^>]*>([^<]+)</button>`))?.[1].trim();
    assert(label && [firstWork, guide].every(html => html.includes('「' + label + '」')), action + ': Modeler and guides agree');
  }
  // The toolbar replaces the initial save labels after a work is opened.
  const toolbar = await read('preview-reconstruction/modeler_app/ui/attachUiShell.js');
  const modelerInfo = await read('app/modeler-info/index.html');
  for (const label of ['保存 一式', '別名保存 一式…']) {
    assert(toolbar.includes(label) && [guide, modelerInfo].every(html => html.includes('「' + label + '」')),
      label + ': work save controls and instructions agree');
  }
  assert(firstWork.includes('「別名保存 一式…」'), 'lesson saves the work package');
  const { contract, scene } = JSON.parse(await read(tutorialModel));
  assert(firstWork.includes(`${contract.targets.length}対象・${contract.relations.length}関係`), 'tutorial counts semantic records');
  const participants = contract.relations.flatMap(r => r.participants);
  assert.equal(participants.length, scene.lines.length, 'one line per participation in this example');
  assert.deepEqual(new Set(participants.map(p => p.line)), new Set(scene.lines.map(l => l.meta.uuid)));
  assert(firstWork.includes(`${scene.lines.length}本`), 'tutorial counts participation lines separately');
  assert(firstWork.includes('href="/docs/usage/author-3dss/#relation-line"') && authoring.includes('id="relation-line"'));
  assert(authoring.includes('href="/docs/usage/first-work/#relation-example"') && firstWork.includes('id="relation-example"'));
  for (const route of ['latest', 'v2.1.0', 'v2.0.0']) {
    const spec = await read(`docs/spec/${route}/index.html`);
    const errata = spec.match(/<aside\b[^>]*id="errata"[^>]*>([\s\S]*?)<\/aside>/)?.[1];
    assert.equal(!!errata, route === 'latest' ? spec.includes('3DSS 仕様書 v2.1.0') : route === 'v2.1.0', route + ': matching errata');
    for (const [, fragment] of (errata ?? '').matchAll(/href="#([^"]+)"/g)) {
      assert(spec.includes('id="' + decodeURIComponent(fragment) + '"'), route + ': missing errata target ' + fragment);
    }
  }
}
assert(firstWork.includes('href="https://3dsl.jp/docs/usage/first-work/"'), 'tutorial production canonical');
assert(!firstWork.includes('name="robots" content="noindex'), 'tutorial is a public reading page');
assert(!firstWork.includes('content="3DSL Docs（SSOT: packages/docs）"'), 'tutorial has a specific search description');
assert(firstWork.includes('data-3dsl-adsense-eligible="0"'), 'tutorial stays ad-free');
if (sitemap) assert(sitemap.includes('https://3dsl.jp/docs/usage/first-work/'), 'tutorial sitemap entry');
for (const match of firstWork.matchAll(/href="(\/[^"?#]*)/g)) {
  const pathname = match[1];
  const file = path.join(dist, pathname.replace(/^\//, ''));
  const info = await stat(file).catch(() => null);
  assert(info && (info.isFile() || (await stat(path.join(file, 'index.html'))).isFile()), `tutorial link: ${pathname}`);
}
for (const file of ['docs/usage/create-save-read/index.html', 'preview-reconstruction/index.html', 'preview-reconstruction/OPEN_MODELS.html']) {
  assert((await read(file)).includes('href="/policy/content-usage#practice-samples"'), `${file}: sample terms entry`);
}
// Check actual guide destinations, including policy and the isolated app routes.
for (const match of guide.matchAll(/href="(\/[^"?#]*)/g)) {
  const pathname = match[1];
  const file = path.join(dist, pathname.replace(/^\//, ''));
  const info = await stat(file).catch(() => null);
  assert(info && (info.isFile() || (await stat(path.join(file, 'index.html'))).isFile()), `guide link: ${pathname}`);
}
for (const file of ['index.html', 'concept/index.html', 'docs/index.html', 'library/index.html', 'policy/index.html', 'contact/index.html']) {
  const html = await read(file);
  assert(!/<script\b[^>]*src="https:\/\/pagead2\.googlesyndication\.com\//.test(html), `${file}: no unconditional Google script`);
  assert(html.includes('name="google-adsense-account"'), `${file}: verification metadata retained`);
}
console.log(`[check:site-publication] PASS: ${index.items.length} detail/data URLs, hidden/list/featured/sitemap/ads policy, guide and its links; no browser or ad-serving claims`);

await import('./content-readability.mjs');

// Unversioned vendor URLs used to be immutable for a year. A warm legacy
// Modeler must preload the exact current validator before its module graph runs.
{
  const { createHash } = await import('node:crypto');
  const { pathToFileURL } = await import('node:url');
  const html = await read('modeler_app/index.html');
  const revision = html.match(/data-versioned-ajv="([a-f0-9]{64})"/)?.[1];
  assert(revision, 'legacy Modeler preloads a content-addressed validator');
  assert(html.includes(`await import("/vendor/ajv/dist/ajv.js?v=${revision}")`));
  const bootName = html.match(/await import\("\.\/(modelerHostBoot\.([a-f0-9]{64})\.js)"\)/);
  assert(bootName, 'legacy Modeler boot has a content-addressed URL');
  assert(html.indexOf(`await import("/vendor/ajv/dist/ajv.js?v=${revision}")`) < html.indexOf(bootName[0]));
  const boot = await readFile(path.join(dist, 'modeler_app', bootName[1]));
  assert.equal(createHash('sha256').update(boot).digest('hex'), bootName[2]);
  assert(boot.equals(await readFile(path.join(site, '../modeler/ssot/modelerHostBoot.js'))));
  assert(boot.includes('ev.origin !== window.location.origin || ev.source !== window.parent'));
  const shim = await read('vendor/ajv/dist/ajv.js');
  assert(shim.includes(`import "./ajv.${revision}.bundle.js"`));
  const bundle = await readFile(path.join(dist, 'vendor/ajv/dist', `ajv.${revision}.bundle.js`));
  assert.equal(createHash('sha256').update(bundle).digest('hex'), revision);
  const headers = await read('_headers');
  assert(headers.includes('/vendor/*\n  Cache-Control: public, max-age=0, must-revalidate'));
  assert(!headers.includes('immutable'), 'unversioned vendor files are revalidated');
  for (const entry of ['/modeler_app', '/modeler_app/', '/modeler_app/index.html']) {
    assert(headers.includes(`${entry}\n  Cache-Control: no-store`), 'Modeler entry is not retained in browser cache');
  }
  const keys = ['Ajv', 'AjvAddFormats', '__createAjv'];
  const previous = keys.map(key => [key, globalThis[key]]);
  try {
    await import(pathToFileURL(path.join(dist, 'vendor/ajv/dist/ajv.js')).href);
    // This is the API the generated preload exposes even to a cached controller.
    const validator = new globalThis.__createAjv({ strict: true });
    const dateTime = validator.compile({ type: 'string', format: 'date-time' });
    assert.equal(dateTime('2026-11-08T00:00:00Z'), true);
    assert.equal(dateTime('not-a-date'), false);
  } finally {
    for (const [key, value] of previous) if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
  }
  console.log('[check:versioned-vendor] PASS current bundle/hash, preload order and date-time validation; no whole-Modeler UI claim.');
}

await import('./public-vendor.mjs');

await import("./library-motion-browser.mjs");
