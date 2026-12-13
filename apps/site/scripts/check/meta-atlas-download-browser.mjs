// Open the actual download in the current public Viewer, by URL and by file.
// Chromium/SwiftShader checks at two viewport sizes are not device-hardware tests.
import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { serveBuild, waitFor, withBrowser } from './site-browser.mjs';

const modelPath = '/meta-atlas/3DSL_MetaAtlas_Viewer.3dss.json';
const bytes = await readFile(new URL('../../dist' + modelPath, import.meta.url));
const expected = JSON.parse(bytes);
const server = await serveBuild();
const screenshots = process.env.META_ATLAS_SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
try {
  for (const width of [360, 1280]) {
    await withBrowser(async page => {
      await page.cmd('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width === 360 });
      const reader = expression => page.evaluate(`(() => {
        const f=document.getElementById('app-viewer-iframe'),w=f?.contentWindow,d=f?.contentDocument;
        return w&&d?(${expression}):null;
      })()`);
      const ready = async mode => {
        await waitFor(() => reader('w.viewerDiagnostics?.snapshot().renderAvailable && !d.getElementById("reading-search-button").disabled'), mode + ' renders', 45000);
        assert.deepEqual(await reader('w.viewerDiagnostics.rawSnapshot()'), expected, mode + ': original data reaches the public reader intact');
        assert(!await reader('/操作を止めました/.test(d.getElementById("contract-status").textContent)'), mode + ': no reader error');
      };

      const downloads = new Map();
      page.events.addEventListener('Browser.downloadWillBegin', ({ detail }) => downloads.set(detail.guid, detail));
      page.events.addEventListener('Browser.downloadProgress', ({ detail }) => {
        if (downloads.has(detail.guid)) downloads.get(detail.guid).state = detail.state;
      });
      await page.cmd('Page.navigate', { url: server.origin + '/meta-atlas/legacy-1.1.6.html' });
      await waitFor(() => page.evaluate('window.metaAtlas && !document.getElementById("status").textContent'), 'dedicated reader');
      const original = await page.evaluate('window.metaAtlas.getDocument()');
      const { document_meta, ...scene } = expected;
      const { document_meta: originalMeta, ...originalScene } = original;
      assert.deepEqual(scene, originalScene, 'public export retains every authored scene field');
      await page.evaluate('document.querySelector("footer a[download]").focus()');
      await page.cmd('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      await page.cmd('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
      const download = await waitFor(() => [...downloads.values()].find(item => item.state === 'completed'), 'native JSON download');
      assert.equal(download.suggestedFilename, '3DSL_MetaAtlas_Viewer.3dss.json');
      const savedPath = path.join(page.downloads, download.suggestedFilename);
      await rename(path.join(page.downloads, download.guid), savedPath);
      assert.deepEqual(await readFile(savedPath), bytes, 'saved file is the released JSON');

      const params = new URLSearchParams({ model: modelPath + '?v=' + document_meta.version, return: '/meta-atlas/' });
      await page.cmd('Page.navigate', { url: server.origin + '/app/viewer/?' + params });
      await ready('URL at ' + width + 'px');
      const before = await reader('w.viewerDiagnostics.snapshot().camera');
      await reader('w.viewerDiagnostics.cameraOrbit(.35,-.18)');
      assert.notDeepEqual(await reader('w.viewerDiagnostics.snapshot().camera'), before, 'loaded diagram responds to orbit');
      assert.deepEqual(await reader('w.viewerDiagnostics.rawSnapshot()'), expected, 'reading does not rewrite text poses or other authored fields');
      const verticalPoint = expected.points.find(point => point.appearance.marker.text?.writing_mode === 'vertical-rl');
      assert(verticalPoint, 'authored vertical point label is available');
      await reader(`w.viewerDiagnostics.select(${JSON.stringify(verticalPoint.meta.uuid)})`);
      await reader('w.viewerDiagnostics.fitSelection()');
      assert.equal(await reader('w.viewerDiagnostics.snapshot().selectedId'), verticalPoint.meta.uuid, 'vertical label can be selected and viewed');
      if (screenshots) {
        const shot = await page.cmd('Page.captureScreenshot', { format: 'png' });
        await writeFile(path.join(screenshots, 'meta-atlas-viewer-' + width + '.png'), Buffer.from(shot.data, 'base64'));
      }

      await page.cmd('Page.navigate', { url: server.origin + '/app/viewer/' });
      await waitFor(() => page.evaluate('location.pathname === "/app/viewer/" && !location.search')
        .then(current => current && reader('w.viewerDiagnostics && w.viewerDiagnostics.rawSnapshot() === null')), 'empty public reader');
      const { root } = await page.cmd('DOM.getDocument');
      const { nodeId } = await page.cmd('DOM.querySelector', { nodeId: root.nodeId, selector: '#app-viewer-open-file' });
      assert(nodeId, 'public local-file input exists');
      await page.cmd('DOM.setFileInputFiles', { nodeId, files: [savedPath] });
      await ready('local file at ' + width + 'px');
      console.log(`[check:meta-atlas-download-browser] PASS ${width}px: native download, URL/local-file loading, authored fields and orbit; ${expected.points.length} points / ${expected.lines.length} lines.`);
    });
  }
} finally { await server.close(); }
