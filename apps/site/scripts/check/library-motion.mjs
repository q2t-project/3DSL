import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const assets = new URL('../../src/works/library-previews/', import.meta.url);
const library = new URL('../../../../packages/3dss-content/library/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('../../public/_data/library/library_index.json',import.meta.url)));
const manifest = JSON.parse(readFileSync(new URL('manifest.json',assets)));
const hash = url => createHash('sha256').update(readFileSync(url)).digest('hex');
for (const item of index.items.filter(item=>!item.hidden)) {
  const m=manifest[item.id];
  assert(m, item.id+': add a representative still and motion preview before publishing');
  for (const [url, sha] of [
    [new URL(item.id+'/model.3dss.json',library),m.modelSha256],
    [new URL('../'+m.reader+'/atlas.html',assets),m.readerSha256],
    [new URL(item.id+'.webp',assets),m.posterSha256],
    [new URL(item.id+'.mp4',assets),m.motionSha256],
  ]) {
    assert(existsSync(url), 'missing '+url.pathname);
    assert.equal(hash(url),sha, item.id+': reconcile preview with the current public source '+url.pathname);
  }
}
console.log('[check:library-motion] PASS published IDs, source and preview hashes');
