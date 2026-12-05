// Follow the published links with native Enter, including real new tabs.
// This checks navigation and loaded data, not a first-time reader's understanding.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { connectDevTools } from '../lib/devtools.mjs';
import { serveBuild, waitFor, withBrowser } from './site-browser.mjs';

const server = await serveBuild();
const results = [];
try {
  for (const width of [360, 1280]) {
    await withBrowser(async page => {
      const contexts = new Map();
      let academicSession = null;
      page.events.addEventListener('Runtime.executionContextCreated', ({detail}) => contexts.set(detail.context.id, detail.context));
      page.events.addEventListener('Runtime.executionContextDestroyed', ({detail}) => contexts.delete(detail.executionContextId));
      page.events.addEventListener('Runtime.executionContextsCleared', () => contexts.clear());
      page.events.addEventListener('Target.detachedFromTarget', ({detail}) => { if (detail.sessionId===academicSession) academicSession=null; });
      await page.cmd('Runtime.enable');
      // Inspect the real sandboxed reader through DevTools without changing its
      // origin or sandbox permissions. An opaque-origin iframe can have its own
      // process and DevTools target, outside the parent's Runtime contexts.
      async function academic(expression) {
        const source = 'location.pathname === "/library/26112201/read/" && window.unifiedAtlasScene ? (' + expression + ') : null';
        for (const context of contexts.values()) {
          if (!context.auxData?.isDefault) continue;
          let value;
          try {
            value = await page.cmd('Runtime.evaluate', {
              contextId: context.id, awaitPromise: true, returnByValue: true,
              expression: source,
            });
          } catch (error) {
            if (/Cannot find context|Execution context was destroyed/.test(error.message)) continue;
            throw error;
          }
          if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
          if (value.result.value != null) return value.result.value;
        }
        if (!academicSession) {
          const {targetInfos} = await page.cmd('Target.getTargets');
          const candidates = targetInfos.filter(target => target.type==='iframe' && target.url===server.origin+'/library/26112201/read/');
          if (!candidates.length) return null;
          assert.equal(candidates.length, 1, 'one academic iframe target');
          academicSession = (await page.cmd('Target.attachToTarget', {targetId:candidates[0].targetId,flatten:true})).sessionId;
        }
        let value;
        try {
          value = await page.cmd('Runtime.evaluate', {expression:source,awaitPromise:true,returnByValue:true}, academicSession);
        } catch (error) {
          if (/Session.*not found|No session|Target closed/.test(error.message)) { academicSession=null; return null; }
          if (/Cannot find default execution context/.test(error.message)) return null;
          throw error;
        }
        if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
        return value.result.value ?? null;
      }
      const academicView = `(() => {
        const api=window.unifiedAtlasScene,c=api.getCamera(),s=api.getState();
        return {camera:{view:c.view,yaw:c.yaw,elev:c.elev,scale:c.scale,fitScale:c.fitScale,width:c.width,height:c.height,pivot:c.pivot,pan:c.pan},
          selection:{spatial:s.unifiedSpatial,overview:s.unifiedOverview,scope:s.unifiedScope}};
      })()`;
      function sameAcademicView(actual, expected, label) {
        assert.deepEqual(actual.selection, expected.selection, label + ': selection');
        assert.equal(actual.camera.view, expected.camera.view, label + ': orientation mode');
        for (const key of ['width','height','yaw','elev','scale','fitScale']) {
          assert(Math.abs(actual.camera[key]-expected.camera[key]) <= 1e-8*Math.max(1,Math.abs(expected.camera[key])), label + ': ' + key);
        }
        for (const key of ['pivot','pan']) actual.camera[key].forEach((value,i) => {
          assert(Math.abs(value-expected.camera[key][i]) <= 1e-8*Math.max(1,Math.abs(expected.camera[key][i])), label + ': ' + key + '[' + i + ']');
        });
      }
      async function configure(p) {
        await p.cmd('Page.enable');
        await p.cmd('Network.enable');
        await p.cmd('Network.setBlockedURLs', { urlPatterns: [
          { urlPattern: server.origin + '/*', block: false },
          { urlPattern: 'http://*:*/*', block: true }, { urlPattern: 'https://*:*/*', block: true },
        ] });
        await p.cmd('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width === 360 });
      }
      const inReader = (p, expression) => p.evaluate('(() => {const f=document.getElementById("app-viewer-iframe"),d=f?.contentDocument,w=f?.contentWindow;return d&&w?(' + expression + '):null;})()');
      async function go(p, route) {
        await p.cmd('Page.navigate', { url: server.origin + route });
        await waitFor(() => p.evaluate('location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete"'), route);
      }
      async function click(p, selector, reader = false) {
        // Native Enter activates the actual published anchor/button, without
        // replacing its target or racing load-time scroll restoration.
        const expression = '(() => {const doc=' + (reader ? 'd' : 'document') + ',el=doc.querySelector(' + JSON.stringify(selector) + ');if(!el?.getClientRects().length)throw new Error("Missing or hidden control: " + ' + JSON.stringify(selector) + ');el.scrollIntoView({block:"center"});el.focus();return doc.activeElement===el;})()';
        assert(await (reader ? inReader(p, expression) : p.evaluate(expression)), 'focus ' + selector);
        const y = await p.evaluate('Math.round(scrollY)');
        await p.cmd('Input.dispatchKeyEvent', { type:'keyDown', key:'Enter', code:'Enter', windowsVirtualKeyCode:13, text:'\r', unmodifiedText:'\r' });
        await p.cmd('Input.dispatchKeyEvent', { type:'keyUp', key:'Enter', code:'Enter', windowsVirtualKeyCode:13 });
        return y;
      }
      async function ready(p, model) {
        await waitFor(() => inReader(p, '!!w.viewerDiagnostics?.snapshot().renderAvailable && !d.getElementById("reading-search-button").disabled'), 'render ' + model, 45000);
        const sharedType = await inReader(p, 'w.getComputedStyle(d.getElementById("reading-search-button")).fontFamily === w.getComputedStyle(d.documentElement).fontFamily');
        assert(sharedType, 'Viewer controls inherit the shared interface font');
        assert.equal((await inReader(p, 'w.viewerBootReady')).ok, true, 'initial opening completes before another action');
        assert.deepEqual(await inReader(p, 'w.viewerDiagnostics.rawSnapshot()'), JSON.parse(await readFile(new URL('../../dist' + model, import.meta.url), 'utf8')));
      }
      async function inspectAndReturn(p, model, route, fromList) {
        await ready(p, model);
        if (width === 360) {
          await click(p, '#reading-tab-find', true);
          await waitFor(() => inReader(p, 'd.body.dataset.readingPanel==="find" && d.getElementById("reading-results").open'), 'find panel opens');
        }
        else await click(p, '#reading-result-summary', true);
        await click(p, '#reading-result-list .result-button', true);
        await waitFor(() => inReader(p, 'w.viewerDiagnostics.snapshot().selectedId'), 'native selection');
        if (width === 360) {
          await waitFor(() => inReader(p, 'd.body.dataset.readingPanel==="diagram"'), 'selection returns to the diagram');
          await click(p, '#reading-tab-menu', true);
        }
        const back = await inReader(p, '(() => {const a=d.getElementById("reading-return");return {hidden:a.hidden,href:a.href,target:a.target,height:a.getBoundingClientRect().height};})()');
        assert(!back.hidden && back.height >= 44, 'visible native return link');
        const destination = new URL(back.href);
        assert.equal(destination.origin + destination.pathname, server.origin + route);
        if (fromList) {
          const list = route === '/library/' ? destination.searchParams : new URLSearchParams(destination.searchParams.get('list'));
          assert.equal(list.get('q'), '26'); assert.equal(list.get('sort'), 'title');
          assert.equal(Number(list.get('scroll')), fromList.scroll, 'list scroll at ' + width + 'px via ' + destination.href);
        } else assert.equal(back.href, server.origin + route);
        assert.equal(back.target, '_top');
        await click(p, '#reading-return', true);
        await waitFor(() => p.evaluate('location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete" && !!document.querySelector("main h1")'), 'return to ' + route);
        assert.equal(await p.evaluate('!!document.getElementById("app-viewer-iframe")'), false, 'return leaves the Viewer host');
      }
      await configure(page);
      // The tour shares the real home iframe with its controls. A stage counter
      // alone can advance even if fitting the camera throws before focus moves.
      if (width === 360) {
        // A portrait phone with browser chrome leaves about 455px for the iframe.
        await page.cmd('Emulation.setDeviceMetricsOverride', { width, height: 704, deviceScaleFactor: 1, mobile: true });
      }
      await go(page, '/');
      const tour = expression => page.evaluate(`(() => {
        const frame = document.querySelector('iframe.meta-atlas');
        const d = frame?.contentDocument, w = frame?.contentWindow;
        return d && w && (${expression});
      })()`);
      await waitFor(() => tour('d.querySelector("#tour-start")?.getClientRects().length && !!w.metaAtlas'), 'home atlas tour');
      await tour('d.querySelector("#tour-start").click()');
      const cameras = new Set();
      for (let step = 1; step <= 4; step++) {
        const state = await tour(`({
          error: d.querySelector('#status').textContent,
          count: d.querySelector('#tour-count').textContent,
          focus: d.activeElement.id,
          camera: w.metaAtlas.getCamera()
        })`);
        assert.equal(state.error, '', 'tour step ' + step + ' at ' + width + 'px: ' + state.error);
        assert.equal(state.count, step + ' / 4');
        assert.equal(state.focus, 'tour-title');
        cameras.add(JSON.stringify(state.camera));
        await tour('d.querySelector("#tour-next").click()');
      }
      assert.equal(cameras.size, 4, 'each tour stop has its own camera');
      assert(await tour('d.querySelector("#atlas-tour").hidden && d.activeElement.id === "tour-start" && !d.querySelector("#status").textContent'));
      if (width === 360) await configure(page);
      // The embedded guide keeps the same browsing context while enlarged,
      // including the academic atlas's former separate explore route.
      for (const id of ['26120301', '26112201']) {
        await go(page, '/library/' + id + '/');
        await page.evaluate('window.__guideFrame=document.querySelector("[data-guided-stage] iframe");window.__guideWindow=window.__guideFrame.contentWindow;window.__guideReloads=0;window.__guideFrame.addEventListener("load",()=>window.__guideReloads++);');
        let before;
        if (id === '26112201') {
          await waitFor(() => academic('window.unifiedAtlasScene.getCamera().width > 0'), 'academic scene initialised');
          await academic(`(() => {
            const group=document.getElementById('unified-group');
            group.value=[...group.options].find(option=>option.value).value;
            group.dispatchEvent(new Event('change'));
            return true;
          })()`);
          await waitFor(() => academic(`(() => {
            const c=window.unifiedAtlasScene.getCamera(),r=document.getElementById('unified-scene').getBoundingClientRect();
            return c.width===Math.round(r.width) && c.height===Math.round(r.height) && c.width>0 && c.height>0;
          })()`), 'academic selected layout');
          await academic('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
          await academic('(() => {const api=window.unifiedAtlasScene;api.orbitBy(13,-7);api.zoomBy(1.2);api.panBy(29,-17);return true;})()');
          before = await academic(academicView);
          assert(before.selection.spatial?.groupId, 'a group is selected before enlargement');
        }
        for (let cycle=0; cycle < (before ? 2 : 1); cycle++) {
          await click(page, '[data-guided-expand]');
          await waitFor(() => page.evaluate('document.querySelector("[data-guided-stage]").hasAttribute("data-expanded") && document.activeElement===document.querySelector("[data-guided-close]")'), 'embedded guide enlarged ' + id);
          if (before) {
            await waitFor(() => academic(`(() => {
              const c=window.unifiedAtlasScene.getCamera(),r=document.getElementById('unified-scene').getBoundingClientRect();
              return c.width===Math.round(r.width) && c.height===Math.round(r.height) &&
                (c.width!==${before.camera.width} || c.height!==${before.camera.height});
            })()`), 'academic enlarged layout');
            await academic('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
            await academic('(window.__guideEnlargedCamera=window.unifiedAtlasScene.getCamera(),true)');
          }
          await click(page, '[data-guided-close]');
          await waitFor(() => page.evaluate('!document.querySelector("[data-guided-stage]").hasAttribute("data-expanded")'), 'embedded guide restored ' + id);
          assert(await page.evaluate('location.pathname==='+JSON.stringify('/library/'+id+'/')+' && document.querySelector("[data-guided-stage] iframe")===window.__guideFrame && window.__guideFrame.contentWindow===window.__guideWindow && window.__guideReloads===0'), 'enlargement keeps the original iframe ' + id);
          if (before) {
            await waitFor(() => academic(`(() => {const c=window.unifiedAtlasScene.getCamera();return c.width===${before.camera.width} && c.height===${before.camera.height};})()`), 'academic restored layout');
            sameAcademicView(await academic(academicView), before, 'academic enlargement round trip ' + cycle + ' at ' + width + 'px');
            // Returning to a saved place from the enlarged viewport uses the
            // same conversion as the resize itself.
            await academic('(window.unifiedAtlasScene.restoreCamera(window.__guideEnlargedCamera),true)');
            sameAcademicView(await academic(academicView), before, 'academic saved enlarged camera at ' + width + 'px');
          }
        }
        if (academicSession) {
          await page.cmd('Target.detachFromTarget', {sessionId:academicSession});
          academicSession = null;
        }
      }
      // A consistent legend is available in each hosted reader, without
      // replacing its own diagram or work-specific guidance.
      const legendHeadings = ['この図の範囲','軸と配置','点と形','線と方向','名前と文字','今の選択','図と解説の対応','根拠と整理','操作方法'];
      for (const id of ['26111901','26112101','26112201','26120301','26120302']) {
        await go(page, '/library/'+id+'/read/');
        await click(page, '#atlas-common-legend');
        await waitFor(() => page.evaluate('document.getElementById("atlas-common-legend-dialog").open'), 'legend opens ' + id);
        const legend = await page.evaluate(`(() => {
          const d=document.getElementById('atlas-common-legend-dialog'),r=d.getBoundingClientRect();
          return {headings:[...d.querySelectorAll('h3')].map(h=>h.textContent),
            body:[...d.querySelectorAll('.atlas-legend-section p')].every(p=>p.textContent.trim().length>0),
            fits:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,
            link:d.querySelector('a').getAttribute('href')};
        })()`);
        assert.deepEqual(legend.headings, legendHeadings, id + ': common order');
        assert(legend.body && legend.fits, id + ': legend content and bounds at ' + width + 'px');
        assert.equal(legend.link, '/library/'+id+'/#work-notes');
        await click(page, '#atlas-common-legend-close');
        await waitFor(() => page.evaluate('!document.getElementById("atlas-common-legend-dialog").open && document.activeElement.id==="atlas-common-legend"'), 'legend close restores focus ' + id);
      }
      await go(page, '/library/');
      assert.equal(await page.evaluate('document.querySelector("[data-library-id=\\\"26112201\\\"] [data-preview-frame]").getAttribute("data-preview-frame")'), '135', 'academic overview frame');
      // Fit the current-time branch before switching to the length branch.
      await go(page, '/library/26120301/read/');
      await waitFor(() => page.evaluate('!!document.querySelector("#map [data-point]")'), 'Time Atlas map draws');
      await click(page, '[data-lens="now13"]');
      assert.equal(await page.evaluate('document.querySelector("#panel h2").textContent'), '現在');
      await click(page, '[data-core-fit="branch"]');
      assert.equal(await page.evaluate(`document.querySelector('[data-core-fit="back"]').disabled`), false);
      await click(page, '[data-lens="len13"]');
      assert.equal(await page.evaluate('document.querySelector("#panel h2").textContent'), '長さ');
      await waitFor(() => page.evaluate(`(() => {
        const map = document.querySelector('#map');
        const frame = map.getBoundingClientRect();
        return ['len13', 'scale13', 'measured22', 'felt22'].every(id => {
          const point = map.querySelector('[data-point="' + id + '"][transform^="translate("]');
          if (!point) return false;
          const box = point.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && box.left >= frame.left && box.right <= frame.right &&
            box.top >= frame.top && box.bottom <= frame.bottom;
        });
      })()`), '長さの四点が図内に収まる (' + width + 'px)');
      await click(page, '#crossRead');
      await click(page, '[data-cross][aria-label^="長さ・経験"]');
      assert.match(await page.evaluate('document.querySelector("#crossGo").textContent'), /感じた長さ/);
      await click(page, '#crossGo');
      await waitFor(() => page.evaluate(`!document.querySelector('dialog').open &&
        document.querySelector('#panel .core-inspection h3')?.textContent === '感じた長さ'`), '長さ×経験から感じた長さを開く');
      const opened = [];
      page.events.addEventListener('Page.windowOpen', ({detail}) => opened.push({url:detail.url,userGesture:detail.userGesture}));
      const targets = async () => (await (await fetch('http://127.0.0.1:' + page.port + '/json/list')).json()).filter(t => t.type === 'page');
      for (const [article, model] of [
        ['/docs/works/knowledge-questions/', '/preview-reconstruction/models/knowledge_questions.3dsl-work.json'],
        ['/docs/usage/first-work/', '/preview-reconstruction/models/first_work.3dsl-work.json'],
      ]) {
        await go(page, '/library/');
        await click(page, '.work-guides summary');
        await click(page, '.work-guides a[href="' + article + '"]');
        await waitFor(() => page.evaluate('location.pathname===' + JSON.stringify(article) + ' && document.readyState==="complete"'), 'Library to article');
        const selector = 'main a[href^="/app/viewer/?model=' + model + '"]';
        const link = await page.evaluate('(() => {const a=document.querySelector(' + JSON.stringify(selector) + ');return {href:a.href,target:a.target};})()');
        assert.equal(new URL(link.href).searchParams.get('return'), article, 'article declares its own return route');
        assert.equal(link.target, '_blank');
        const before = new Set((await targets()).map(t => t.id));
        opened.length = 0;
        await click(page, selector);
        const target = await waitFor(async () => (await targets()).find(t => !before.has(t.id) && new URL(t.url).pathname === '/app/viewer/'), 'new Viewer tab').catch(async error => {
          console.log('[reading-journey] popup failure ' + JSON.stringify({width, article,opened, targets: (await targets()).map(t => ({id:t.id,url:t.url})), source:await page.evaluate('({url:location.href,focus:document.activeElement?.outerHTML,scrollY})')}));
          throw error;
        });
        const child = await connectDevTools(target.webSocketDebuggerUrl);
        try {
          await configure(child);
          await child.cmd('Page.bringToFront');
          await inspectAndReturn(child, model, article);
          assert.equal(await page.evaluate('location.pathname'), article, 'original article tab remains open');
          results.push({ width, source: article, newTab: true, returnTo: article });
        } finally { child.close(); await page.cmd('Target.closeTarget', { targetId: target.id }); }
        await page.cmd('Page.bringToFront');
      }
      const model = '/_data/library/26010501/model.3dss.json';
      // A shorter viewport gives even the three-card public list room to scroll on desktop.
      await page.cmd('Emulation.setDeviceMetricsOverride', { width, height: 480, deviceScaleFactor: 1, mobile: width === 360 });
      for (const detail of [false, true]) {
        await go(page, '/library/');
        await page.evaluate(`(() => {const q=document.getElementById('search'), s=document.getElementById('sort');
          q.value='26'; q.dispatchEvent(new Event('input')); s.value='title'; s.dispatchEvent(new Event('change'));})()`);
        let listScroll;
        const route = detail ? '/library/26010501/' : '/library/';
        if (detail) {
          listScroll = await click(page, '[data-library-id="26010501"] .work-detail');
          await waitFor(() => page.evaluate('location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete"'), 'Library to work details');
        }
        const selector = detail ? 'main a[href^="/app/viewer/?"]' : '[data-library-id="26010501"] .reading-viewer';
        const y = await click(page, selector);
        if (!detail) listScroll = y;
        await inspectAndReturn(page, model, route, { scroll: listScroll });
        if (detail) await click(page, 'main a[href^="/library/?"]');

        const listRestored = () => page.evaluate(`location.pathname==='/library/' && document.readyState==='complete' &&
          document.getElementById('search')?.value==='26' && document.getElementById('sort')?.value==='title' &&
          Math.abs(scrollY-${listScroll}) <= 1`);
        await waitFor(listRestored, 'explicit return restores list filters and position');
        assert(listScroll > 0, 'fixture scrolls before leaving the list');
        listScroll = await click(page, '[data-library-id="26010501"] ' + (detail ? '.work-detail' : '.reading-viewer'));
        await waitFor(() => page.evaluate('location.pathname!=="/library/" && document.readyState==="complete"'), 'leave list again');
        await page.evaluate('history.back()');
        await waitFor(listRestored, 'browser Back restores list filters and position');
        results.push({ width, source: route, newTab: false, returnTo: route });
      }
      // A healthy Viewer must not offer the removed host button as a bypass
      // around the reader's same-origin/credential checks.
      for (const raw of ['https://foreign.invalid/', 'javascript:alert(1)', server.origin.replace('://', '://u:p@') + '/private']) {
        await page.cmd('Page.navigate', { url: server.origin + '/app/viewer/?' + new URLSearchParams({ model: '/preview-reconstruction/models/first_work.3dsl-work.json', return: raw }) });
        await ready(page, '/preview-reconstruction/models/first_work.3dsl-work.json');
        assert(await inReader(page, 'd.getElementById("reading-return").hidden'));
        assert.equal(await inReader(page, '[...d.querySelectorAll("#reading-host-actions button")].some(b=>b.textContent.includes("元のページ"))'), false);
      }
    });
  }
  console.log('[check:reading-journey] PASS ' + JSON.stringify({ journeys: results, unsafeReturnCases: 6, scope: 'Chromium viewport checks, including explicit return and browser Back to the filtered list' }));
} finally { await server.close(); }

// Follow the work page and full Viewer through a whole-to-detail round trip.
await import('./atlas-zoom.mjs');
await import('./atlas-handoff.mjs');
