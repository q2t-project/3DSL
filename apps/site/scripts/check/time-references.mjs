// The source registry must reach every published Time reader unchanged, and
// stale IDs or unsafe URLs must fail the build rather than become dead links.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import { readerSourceRegistry, resolveReadingSources, withTimeSources } from '../../src/lib/readerSources.ts';
import { readingPaths } from '../../src/lib/libraryPresentation.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const read = relative => readFile(path.join(root, relative), 'utf8');
const graphFrom = html => JSON.parse(/<script\b(?=[^>]*\bid=["']graph["'])[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? 'null');

export async function checkTimeReferences({ built = true } = {}) {
  const [raw, metaText, content, modelText] = await Promise.all([
    read('apps/site/src/works/time-atlas/atlas.html'),
    read('packages/3dss-content/library/26120301/_meta.json'),
    read('packages/3dss-content/library/26120301/content.md'),
    read('packages/3dss-content/library/26120301/model.3dss.json'),
  ]);
  const meta = JSON.parse(metaText);
  const registry = readerSourceRegistry(meta.references, '26120301');
  const rendered = withTimeSources(raw, meta.references);
  const graph = graphFrom(rendered);
  const { document_meta: doc, points } = JSON.parse(modelText);
  assert.equal(graph.version, doc.version, 'guide and model versions agree');
  assert.equal(graph.date, new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date(doc.revised_at)), 'guide displays the model revision date in Japan');
  assert.equal(doc.reference, meta.references.map(({ title, url }) => title + '  ' + url).join('\n'),
    'downloadable model lists the same bibliography as the reader');
  assert.deepEqual(graph.sources, registry, 'generated reader preserves every source ID, title and URL');
  const template = graphFrom(raw);
  assert.deepEqual({ ...graph, sources: null }, { ...template, sources: null }, 'source injection leaves graph meaning and all reference IDs unchanged');
  assert(!rendered.includes('__3DSL_REFERENCE_REGISTRY__'), 'no source placeholder is published');
  const links = resolveReadingSources(readingPaths['26120301'].sources, meta.references, '26120301');
  assert.equal(links.length, 1);
  assert.deepEqual(links[0], { label: readingPaths['26120301'].sources[0].label, ...registry.feel, referenceId: 'feel' }, 'entry question resolves its existing research through the canonical registry');
  assert(!('url' in readingPaths['26120301'].sources[0]), 'entry question does not maintain a second source URL');

  const anchors = [...content.matchAll(/\]\(#reference-([a-z][a-z0-9-]*)\)/g)].map(match => match[1]);
  assert(anchors.length > 0, 'work notes link to the source registry');
  for (const id of anchors) assert(Object.hasOwn(registry, id), 'work notes have no missing source anchor: ' + id);
  for (const source of Object.values(registry)) assert(!content.includes(source.url), 'work notes do not independently maintain source URLs');

  // Two sources describe different periods and different measures of working time.
  for (const [nodeId, sourceId, measure] of [
    ['seasons', 'tomioka', /平均.*約8時間/],
    ['mill1872', 'tomioka-opening', /創業時.*7時間45分.*日曜日/],
  ]) {
    const node = graph.nodes.find(n => n.id === nodeId);
    assert.equal(node.source, sourceId);
    assert.match(node.detail, measure);
    assert(anchors.includes(sourceId), 'work notes link to ' + sourceId);
    const { title, url } = registry[sourceId];
    const point = points.find(p => p.signification.name === [node.year, node.label].filter(Boolean).join(' '));
    assert.equal(point.meta.creator_memo, node.detail + '\n' + title + '  ' + url, 'model and reader agree on ' + nodeId);
  }
  assert.notEqual(registry.tomioka.url, registry['tomioka-opening'].url);
  assert.doesNotMatch(modelText + rendered, /tomiokaseishi3ijin\.pdf|平均7時間45分/);

  const missing = meta.references.filter(reference => reference.id !== 'feel');
  assert.throws(() => withTimeSources(raw, missing), /unknown source feel/, 'missing node/case bibliography is rejected');
  assert.throws(() => resolveReadingSources(readingPaths['26120301'].sources, missing, '26120301'), /unknown source feel/, 'missing entry source is rejected');
  assert.throws(() => readerSourceRegistry([...meta.references, meta.references[0]], '26120301'), /duplicate reference ID/, 'ambiguous bibliography is rejected');
  for (const url of ['javascript:alert(1)', 'data:text/html,source', '/local-source', 'https://user:secret@example.com/', 'https://example.com/\nsource']) {
    const changed = structuredClone(meta.references);
    changed[0].url = url;
    assert.throws(() => withTimeSources(raw, changed), /source URL/, 'unsafe source URL is rejected: ' + JSON.stringify(url));
  }
  const changed = structuredClone(meta.references);
  changed.find(reference => reference.id === 'feel').title = 'Updated source </script> title';
  const changedHtml = withTimeSources(raw, changed);
  assert.equal(graphFrom(changedHtml).sources.feel.title, 'Updated source </script> title', 'a registry edit reaches the reader without breaking its JSON script');
  assert.equal(resolveReadingSources(readingPaths['26120301'].sources, changed, '26120301')[0].title, 'Updated source </script> title', 'the same registry edit reaches the entry citation');
  assert(!changedHtml.includes('Updated source </script> title'), 'source titles cannot close the embedded JSON script');

  if (built) {
    const [reader, page, publishedMeta] = await Promise.all([
      read('apps/site/dist/library/26120301/read/index.html'),
      read('apps/site/dist/library/26120301/index.html'),
      read('apps/site/dist/_data/library/26120301/_meta.json'),
    ]);
    assert(!reader.includes('__3DSL_REFERENCE_REGISTRY__'), 'published reader has no source template');
    assert.deepEqual(graphFrom(reader), graph, 'actual built reader uses the complete injected graph');
    const compatible = JSON.parse(/const compatibleRevisions=(\[[^\]]*\])/.exec(reader)?.[1] ?? '[]');
    assert(compatible.includes('73954d803fa8c3f22d30765c8669e849942898c90fe550ca8ebd800cbcdadaac'),
      'citation corrections preserve bookmarks from the published 1.15.0 reader');
    assert.deepEqual(JSON.parse(publishedMeta).references, meta.references, 'published bibliography is the source registry');
    for (const id of Object.keys(registry)) assert(page.includes(`id="reference-${id}"`), 'published reference is addressable: ' + id);
    for (const id of anchors) assert(page.includes(`href="#reference-${id}"`), 'published work note reaches the reference: ' + id);
    assert(page.includes(`href="${registry.feel.url}"`), 'published entry still reaches the original research');
  }
  return { sources: Object.keys(registry).length, noteLinks: anchors.length, published: built };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const result = await checkTimeReferences({ built: !process.argv.includes('--source-only') });
  console.log('[check:time-references] PASS', JSON.stringify(result));
}
