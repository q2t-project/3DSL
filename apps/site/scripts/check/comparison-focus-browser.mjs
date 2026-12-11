// Run after sync:reconstruction-preview. Requires Playwright and CHROME_PATH.
// COMPARISON_MODEL_PATH optionally tests Tractatus_Atlas_v0.2.1.3dss.json.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../public/', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const modelPath = process.env.COMPARISON_MODEL_PATH ??
  fileURLToPath(new URL('../../../../packages/3dss-content/library/26111901/model.3dss.json', import.meta.url));
const model = JSON.parse(await readFile(modelPath, 'utf8'));
const comparison = model.comparisons[0];
const sharedPoint = model.points.find(point => comparison.cases.every(item => item.element_refs.includes(point.meta.uuid)));
assert(sharedPoint, 'The fixture needs a common point in both comparison cases');
const sharedName = sharedPoint.signification.name;
const mimeTypes = {'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html','.wasm':'application/wasm'};

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const filename = path.resolve(root, '.' + decodeURI(url.pathname));
  if (!filename.startsWith(root)) {
    res.writeHead(403).end();
    return;
  }
  try {
    const file = await readFile(filename);
    res.setHeader('Content-Type', mimeTypes[path.extname(filename)] ?? 'application/octet-stream');
    res.end(file);
  } catch {
    res.writeHead(404).end();
  }
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  for (const width of [390, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/preview-reconstruction/contract_viewer/reader.html`);
    await page.evaluate(() => window.viewerBootReady);
    await page.locator('#contract-open').setInputFiles(modelPath);
    await page.waitForFunction(() => window.viewerDiagnostics.snapshot().renderAvailable);
    const frame = sharedPoint.appearance.frames?.[0];
    if (frame != null) await page.evaluate(value => window.viewerDiagnostics.setFrame(value), frame);
    await page.evaluate(async () => {
      await window.viewerDiagnostics.cameraOrbit(0.2, 0.1);
      await window.viewerDiagnostics.cameraZoom(-0.12);
    });
    await page.evaluate(id => window.viewerDiagnostics.select(id), sharedPoint.meta.uuid);

    const snapshot = () => page.evaluate(() => window.viewerDiagnostics.snapshot());
    const openComparison = async () => {
      if (width === 390 && await page.locator('#reading-sheet').isHidden()) {
        await page.locator('#reading-selection-info').click();
      }
      const detail = page.locator('#contract-reading details').filter({ has: page.locator('summary').getByText('条件違いの比較', { exact: true }) });
      if (await detail.getAttribute('open') === null) await detail.locator('summary').click();
      return detail;
    };
    const initial = await snapshot();
    assert.equal(initial.selectedId, sharedPoint.meta.uuid, sharedName);
    assert.equal(initial.comparisonFocus, null);
    const fixedView = ({camera, frame, filters, scope, selectedId}) => ({camera, frame, filters, scope, selectedId});
    for (const caseIndex of [0, 1, 0]) {
      const item = comparison.cases[caseIndex];
      const details = await openComparison();
      await details.locator(`button[data-comparison-id="${comparison.id}"][data-comparison-case="${caseIndex}"]`).click();
      await page.waitForFunction(({ id, value }) => {
        const focus = window.viewerDiagnostics.snapshot().comparisonFocus;
        return focus?.comparisonId === id && focus.caseIndex === value;
      }, {id: comparison.id, value: caseIndex});
      if (width === 390) {
        await page.locator('#reading-sheet').waitFor({state:'hidden'});
      }
      const focused = await snapshot();
      assert.deepEqual(fixedView(focused), fixedView(initial));
      assert.deepEqual(new Set(focused.bridgeState.comparisonFocus), new Set(item.element_refs));
    }
    if (width === 390 && await page.locator('#reading-sheet').isVisible()) {
      await page.locator('#reading-sheet-close').click();
    }
    await page.locator('#reading-comparison-clear').click();
    await page.waitForFunction(() => window.viewerDiagnostics.snapshot().comparisonFocus === null);
    const cleared = await snapshot();
    assert.deepEqual(fixedView(cleared), fixedView(initial));
    assert.equal(cleared.bridgeState.comparisonFocus, null);
    assert.deepEqual(await page.evaluate(() => window.viewerDiagnostics.rawSnapshot()), model);
    assert.deepEqual(errors, []);
    console.log(`PASS comparison focus ${width}px (${path.basename(modelPath)})`);
    await page.close();
  }
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
