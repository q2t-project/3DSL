// Test-only HTTP fixture. No historic work or test route is built or published.
// The event handler and styling come directly from the actual Astro component;
// the neutral iframe and link exercise the same DOM contract as the component.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';

export const work = '/__atlas_ci__/index.html';
export const data = '/_data/library/99123101/model.3dss.json';

export async function atlasStageFixtures(model) {
  const source = await readFile(new URL('../../src/components/AtlasStage.astro', import.meta.url), 'utf8');
  const script = source.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  const style = source.match(/<style>([\s\S]*?)<\/style>/)?.[1];
  assert(script && style, 'AtlasStage client code and CSS must remain available');
  assert.match(source, /<iframe class="atlas-stage" data-atlas-model=\{model\}/);
  const {code} = await transform(script, {loader:'ts',format:'esm'});
  const peek = '/viewer/peek.html?' + new URLSearchParams({model:data,controls:'atlas'});
  const full = '/app/viewer/?' + new URLSearchParams({model:data,return:work});
  const html = `<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atlas Stage test fixture</title><style>body{margin:8px}${style}</style><iframe class="atlas-stage" data-atlas-model="${data}" src="${peek.replaceAll('&','&amp;')}" title="Test Stage" allow="fullscreen" data-swipe-ignore></iframe><a data-atlas-expand="${data}" href="${full.replaceAll('&','&amp;')}">Viewer</a><script type="module">${code}</script></html>`;
  return new Map([[work,Buffer.from(html)],[data,Buffer.from(model)]]);
}
