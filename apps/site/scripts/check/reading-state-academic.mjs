import assert from 'node:assert/strict';
import { waitFor } from './site-browser.mjs';

export const academicReadingStateCase = {
  id: '26112201',
  layout: `(() => {
    const camera = window.unifiedAtlasScene?.getCamera();
    return {ready: !!window.__3dslReadingState && camera?.width > 0 && camera?.height > 0,
      width: camera?.width, height: camera?.height};
  })()`,
  initial: "window.unifiedAtlasScene.getState().unifiedOverview !== 'field-link-neuro-medicine'",
  view: `(() => {
    const scene = window.unifiedAtlasScene, c = scene.getCamera(), state = scene.getState();
    return {selection: state.unifiedOverview, route: state.unifiedScope, angle: [c.yaw,c.elev],
      center: c.pivot, width: c.width, height: c.height, scale: c.scale, point: scene.project([0,0,0])};
  })()`,
  async setup({click, settle}) {
    await click('#unified-first-reading');
    await click('#unified-top');
    await settle();
  }
};

export async function checkAcademicReadingState({page, go, click, settle}) {
  const work = academicReadingStateCase;
  const open = async () => {
    await go(page, '/library/' + work.id + '/read/');
    await waitFor(async () => (await page.evaluate(work.layout))?.ready, 'academic reader layout');
    await settle();
  };
  await open();
  await work.setup({click: selector => click(page, selector), settle});
  const before = await page.evaluate(work.view);
  assert.equal(before.selection, 'field-link-neuro-medicine');
  const saved = await page.evaluate('window.__3dslReadingState.capture()');
  await open();
  assert(await page.evaluate(work.initial));
  assert(await page.evaluate('window.__3dslReadingState.restore(' + JSON.stringify(saved) + ')'));
  await settle();
  assert.deepEqual(await page.evaluate(work.view), before);
}
