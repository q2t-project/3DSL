// Follow the published links with native Enter, including real new tabs.
// This checks navigation and loaded data, not a first-time reader's understanding.
import assert from 'node:assert/strict';
import { readdir, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { connectDevTools } from '../lib/devtools.mjs';
import { checkAtlasControls } from './atlas-controls.mjs';
import { checkReadingState } from './reading-state.mjs';
import { checkTimeReferences } from './time-references.mjs';
import { serveBuild, waitFor, withBrowser } from './site-browser.mjs';

await import('./black-background-browser.mjs');
await checkTimeReferences();
const fixtures = new Map();
const server = await serveBuild(fixtures);
const results = [];
const fullscreenRestoreFocus = [];
const hashchangeFocus = [];
try {
  for (const width of [360, 1280]) {
    await withBrowser(async page => {
      const contexts = new Map();
      let academicSession = null;
      page.events.addEventListener('Runtime.executionContextCreated', ({detail,sessionId}) => { if(!sessionId)contexts.set(detail.context.id, detail.context); });
      page.events.addEventListener('Runtime.executionContextDestroyed', ({detail,sessionId}) => { if(!sessionId)contexts.delete(detail.executionContextId); });
      page.events.addEventListener('Runtime.executionContextsCleared', ({sessionId}) => { if(!sessionId)contexts.clear(); });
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
            if (/Cannot find context|Execution context was destroyed|Inspected target navigated or closed/.test(error.message)) continue;
            throw error;
          }
          if (value.exceptionDetails) throw new Error(value.exceptionDetails.exception?.description || value.exceptionDetails.text);
          if (value.result.value != null) return value.result.value;
        }
        if (!academicSession) {
          const {targetInfos} = await page.cmd('Target.getTargets');
          const {root} = await page.cmd('DOM.getDocument', {depth:0});
          const {nodeId} = await page.cmd('DOM.querySelector', {nodeId:root.nodeId, selector:'[data-guided-stage] iframe'});
          if (!nodeId) return null;
          const {node} = await page.cmd('DOM.describeNode', {nodeId});
          const candidates = targetInfos.filter(target => target.type==='iframe' && target.targetId===node.frameId);
          if (!candidates.length) return null;
          assert.equal(candidates.length, 1, 'one academic iframe target');
          academicSession = (await page.cmd('Target.attachToTarget', {targetId:candidates[0].targetId,flatten:true})).sessionId;
        }
        let value;
        try {
          value = await page.cmd('Runtime.evaluate', {expression:source,awaitPromise:true,returnByValue:true}, academicSession);
        } catch (error) {
          if (/Session.*not found|No session|Target closed|Inspected target navigated or closed/.test(error.message)) { academicSession=null; return null; }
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
      let navigationSequence=0;
      async function go(p, route) {
        const marker=width+':'+(++navigationSequence);
        console.log('[reading-journey] navigate',width,route);
        await p.evaluate('window.__readingJourneyNavigationMarker='+JSON.stringify(marker)+';true');
        const navigation=await p.cmd('Page.navigate', { url: server.origin + route });
        assert(!navigation.errorText,'navigation '+route+': '+navigation.errorText);
        // A same-document hash change cannot satisfy a fresh-page setup.
        if(!navigation.loaderId)await p.cmd('Page.reload');
        await waitFor(async () => {
          try {
            return await p.evaluate('window.__readingJourneyNavigationMarker!=='+JSON.stringify(marker)+
              ' && location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete"');
          } catch(error) {
            if(/Execution context was destroyed|Cannot find default execution context|Inspected target navigated or closed/.test(error.message))return false;
            throw error;
          }
        }, route);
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
          assert.equal(await inReader(p, 'd.getElementById("reading-return").textContent'),
            route === '/library/' ? '検索結果に戻る' : '作品ページに戻る');
          assert.equal(Number(list.get('scroll')), fromList.scroll, 'list scroll at ' + width + 'px via ' + destination.href);
        } else assert.equal(back.href, server.origin + route);
        assert.equal(back.target, '_top');
        const work = await inReader(p, `(() => {
          const a=d.getElementById('reading-work-page'), make=d.querySelector('#reading-header > a[href$="/RECONSTRUCTION.html"]');
          return {hidden:a.hidden,href:a.href,target:a.target,height:a.getBoundingClientRect().height,
            makeLabel:make.textContent,makeTarget:make.target,label:d.getElementById('reading-file').textContent};
        })()`);
        assert.equal(work.makeTarget, '_top');
        assert.equal(work.makeLabel, '作る・ファイルを開く');
        if (route === '/library/') {
          assert(!work.hidden && work.height >= 44);
          assert.equal(work.target, '_top');
          const detail = new URL(work.href);
          assert.equal(detail.origin + detail.pathname, server.origin + workPath);
          assert.equal(detail.searchParams.get('list'), destination.searchParams.toString());
          assert(work.label.includes('因果'), 'the list supplies a work title, not a model filename');
        } else {
          assert(work.hidden, 'no duplicate return or unrelated work link');
        }
        await click(p, '#reading-return', true);
        await waitFor(() => p.evaluate('location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete" && !!document.querySelector("main h1")'), 'return to ' + route);
        assert.equal(await p.evaluate('!!document.getElementById("app-viewer-iframe")'), false, 'return leaves the Viewer host');
      }
      await configure(page);
      // Exercise both the opening walkthrough and the standard embedded reader.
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
      const currentBytes = await readFile(new URL('../../dist/meta-atlas/versions/2.1.0-draft.7/3DSL_WholeStructure.3dss.json', import.meta.url));
      const currentAtlas = JSON.parse(currentBytes);
      // The introduction and the standard reader use one versioned source.
      // Exercise the tour in the real page, then open the on-demand original.
      const openOriginal = async () => {
        await page.evaluate(`(() => {
          const panel = document.querySelector('#original-atlas');
          if (!panel.open) panel.querySelector('summary').click();
          panel.querySelector('iframe').scrollIntoView({block:'center',behavior:'instant'});
          return panel.open;
        })()`);
      };
      const intro = await page.evaluate(`(() => {
        const $ = id => document.getElementById(id);
        const canvas = $('map');
        const data = JSON.parse(canvas.dataset.atlas);
        const playing = $('start').dataset.state === 'pause';
        const rect = canvas.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        const pointer = (action, dy) => canvas.dispatchEvent(new PointerEvent(action, {
          bubbles:true, pointerType:'touch', pointerId:10, button:0, clientX:x, clientY:y+dy
        }));
        const pixels = () => canvas.toDataURL();
        const a = pixels();
        pointer('pointerdown', 0);
        const paused = $('start').dataset.state === 'resume' && pixels() === a;
        pointer('pointermove', 32);
        pointer('pointerup', 32);
        const tilted = pixels() !== a;
        $('s3').click();
        const chapter = document.querySelector('.step[aria-current="step"]').id;
        $('start').click();
        const resumed = $('start').dataset.state === 'pause';
        $('start').click();
        return {heading:$('slogan').textContent, playing, paused, tilted, resumed,
          touchAction:getComputedStyle(canvas).touchAction, chapter,
          points:data.points.map(p=>[p[0],p[1]]), lines:data.lines.map(l=>l.slice(0,3))};
      })()`);
      assert.equal(intro.heading, '知識は構造をなし、言葉は順序を要す。空間に留めた構造が、受け手の時間を解き放つ。');
      assert(intro.playing && intro.paused && intro.tilted && intro.resumed, 'automatic tour, stop on contact, vertical orbit and explicit resume');
      assert.equal(intro.touchAction, 'none');
      assert.equal(intro.chapter, 's3');
      assert.deepEqual(intro.points, currentAtlas.points.map(p=>[p.appearance.position,p.appearance.marker.text.content]));
      const pointIndex = new Map(currentAtlas.points.map((p,i)=>[p.meta.uuid,i]));
      assert.deepEqual(intro.lines, currentAtlas.lines.map(({appearance:a,signification:s})=>
        [pointIndex.get(a.end_a.ref),pointIndex.get(a.end_b.ref),s.caption]));
      await openOriginal();
      await waitFor(() => tour('w.viewerDiagnostics?.snapshot().renderAvailable'), 'current home atlas renders', 45000);
      assert.deepEqual(await tour('w.viewerDiagnostics.rawSnapshot()'), currentAtlas, 'home uses the current versioned original');
      const currentCamera = await tour('w.viewerDiagnostics.snapshot().camera');
      await tour('w.viewerDiagnostics.cameraOrbit(.35,-.18)');
      assert.notDeepEqual(await tour('w.viewerDiagnostics.snapshot().camera'), currentCamera, 'current home atlas responds to orbit');
      assert.deepEqual(await tour('w.viewerDiagnostics.rawSnapshot()'), currentAtlas, 'orbit does not rewrite original');
      // Retain the old tour's full regression in the same embedded environment.
      await page.evaluate('document.querySelector("iframe.meta-atlas").src="/meta-atlas/legacy-1.1.6.html"');
      await waitFor(() => tour('d.querySelector("#tour-start")?.getClientRects().length && !!w.metaAtlas'), 'archived home atlas tour');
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
      // Work revisions must not be mistaken for the pinned 3DSS format version.
      if (width === 360) {
        const originalHtml = await (await fetch(server.origin + '/meta-atlas/legacy-1.1.6.html')).text();
        const embedded = originalHtml.match(/(<script type="application\/json" id="model-data">)([\s\S]*?)(<\/script>)/);
        assert(embedded, 'dedicated reader embeds its model');
        const original = JSON.parse(embedded[2]);
        const fixturePath = '/meta-atlas/work-version-check.html';
        let revisionCase = 0;
        try {
          for (const [patch, error] of [
            [{version:'2.7.3'}, null],
            [{schema_uri:'https://3dsl.jp/schemas/release/v1.1.4/3DSS.schema.json#v1.1.4'}, /3DSS v2\.0\.0/],
            [{schema_uri:original.document_meta.schema_uri.replace(/#.*$/, '#v9.0.0')}, /schema_uri/],
          ]) {
            const model = structuredClone(original);
            Object.assign(model.document_meta, patch);
            fixtures.set(fixturePath, Buffer.from(originalHtml.replace(embedded[0], embedded[1] + JSON.stringify(model) + embedded[3])));
            const query = '?revision-check=' + (++revisionCase);
            await page.evaluate('document.querySelector("iframe.meta-atlas").src=' + JSON.stringify(fixturePath + query));
            const state = await waitFor(() => tour(`w.location.pathname === ${JSON.stringify(fixturePath)} && w.location.search === ${JSON.stringify(query)} && d.readyState === 'complete' && (() => {
              const error = d.querySelector('#status')?.textContent;
              if (error === '文字を準備してる…' || error == null) return null;
              return {error, meta:!error && w.metaAtlas ? w.metaAtlas.getDocument().document_meta : null};
            })()`), 'work revision startup');
            if (error) assert.match(state.error, error, 'unsupported schema URI is rejected');
            else {
              assert.equal(state.error, '', 'another work revision opens under the same schema');
              assert.equal(state.meta.version, '2.7.3');
              assert.equal(state.meta.schema_uri, original.document_meta.schema_uri);
            }
          }
        } finally { fixtures.delete(fixturePath); }
        await go(page, '/');
        await openOriginal();
        await waitFor(() => tour('w.viewerDiagnostics?.snapshot().renderAvailable'), 'current home reader restored', 45000);
      }
      if (width === 360) await configure(page);
      // The normal information entry stays on the work and opens the same guide.
      await go(page, '/library/26122004/');
      await click(page, '[data-information-entry] a.more');
      await waitFor(() => page.evaluate('location.hash==="#example-guide" && document.getElementById("example-guide")?.open'), 'information inline guide');
      assert.equal(await page.evaluate('location.pathname'), '/library/26122004/');

      // The embedded guide keeps the same browsing context while enlarged,
      // including the academic atlas's former separate explore route.
      for (const id of ['26120301', '26112201']) {
        await go(page, '/library/' + id + '/');
        // The initial progress indicator is cleared after pageshow. Check that
        // opening the guide never turns it back on, even briefly.
        await waitFor(() => page.evaluate('!document.getElementById("page-progress").hasAttribute("data-on")'), 'initial loading completed ' + id);
        await page.evaluate(`(() => {
          const progress = document.getElementById("page-progress");
          window.__guideProgress = false;
          new MutationObserver(() => { if (progress.hasAttribute("data-on")) window.__guideProgress = true; })
            .observe(progress, {attributes:true, attributeFilter:["data-on"]});
        })()`);
        await page.evaluate('window.__guideFrame=document.querySelector("[data-guided-stage] iframe");window.__guideWindow=window.__guideFrame.contentWindow;window.__guideReloads=0;window.__guideFrame.addEventListener("load",()=>window.__guideReloads++);');
        let before;
        if (id === '26112201') {
          // With the direct-entry overview above the embedded reader, the
          // sandboxed iframe begins off-screen on narrow viewports. Chromium
          // suspends its requestAnimationFrame until visible. Enter the
          // existing reader before measuring its camera and frame layout.
          // Font layout and the host's load-time scroll restoration can still
          // move the frame after its first scroll. A nonzero cached camera is
          // not evidence that Chromium is delivering ResizeObserver updates.
          await page.evaluate('document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => resolve(true))))');
          const visibleReader = () => page.evaluate(`(() => {
            const frame = window.__guideFrame;
            const rect = frame.getBoundingClientRect();
            if (rect.top < 0 || rect.bottom > innerHeight) {
              frame.scrollIntoView({block:"center", behavior:"instant"});
              return false;
            }
            return rect.height > 0 && rect.width > 0;
          })()`);
          await waitFor(async () => await visibleReader() && await academic('window.unifiedAtlasScene.getCamera().width > 0'), 'visible academic scene initialised');
          await academic(`(() => {
            const group=document.getElementById('unified-group');
            group.value=[...group.options].find(option=>option.value).value;
            group.dispatchEvent(new Event('change'));
            return true;
          })()`);
          await waitFor(async () => await visibleReader() && await academic(`(() => {
            const c=window.unifiedAtlasScene.getCamera(),r=document.getElementById('unified-scene').getBoundingClientRect();
            return c.width===Math.round(r.width) && c.height===Math.round(r.height) && c.width>0 && c.height>0;
          })()`), 'academic selected layout');
          // Synchronize the visible host's paint; the opaque iframe may throttle its
          // own rAF even while camera geometry is already available.
          await page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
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
            // Synchronize the visible host's paint; the opaque iframe may throttle its
            // own rAF even while camera geometry is already available.
            await page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
            await academic('(window.__guideEnlargedCamera=window.unifiedAtlasScene.getCamera(),true)');
          }
          const checkExitFocus=!!before&&width===1280&&cycle===1;
          const nativeFullscreen=checkExitFocus&&await page.evaluate('document.fullscreenElement===document.querySelector("[data-guided-stage]")');
          try {
            if(nativeFullscreen)await page.evaluate(`(() => {
              const descriptor=Object.getOwnPropertyDescriptor(document,'exitFullscreen'),original=document.exitFullscreen;
              const held=window.__heldFullscreenExit={calls:0,ready:false,released:false};
              let release,cleaned=false;
              window.__releaseFullscreenExit=()=>release?.();
              window.__cleanupFullscreenExit=()=>{
                cleaned=true;release?.();
                if(descriptor)Object.defineProperty(document,'exitFullscreen',descriptor);else delete document.exitFullscreen;
                delete window.__heldFullscreenExit;delete window.__releaseFullscreenExit;delete window.__cleanupFullscreenExit;
              };
              document.exitFullscreen=function(...args){
                held.calls++;
                // Perform the real browser exit; delay only its await continuation.
                return Reflect.apply(original,this,args).then(value=>{
                  if(cleaned)return value;
                  return new Promise(resolve=>{
                    held.ready=true;release=()=>{held.released=true;resolve(value);};
                  });
                });
              };
            })()`);
            await click(page, '[data-guided-close]');
            await waitFor(() => page.evaluate('!document.querySelector("[data-guided-stage]").hasAttribute("data-expanded")'), 'embedded guide restored ' + id);
            assert.equal(await page.evaluate('window.__guideProgress || document.getElementById("page-progress").hasAttribute("data-on")'), false, 'no navigation while enlarging ' + id);
            assert(await page.evaluate('location.pathname==='+JSON.stringify('/library/'+id+'/')+' && document.querySelector("[data-guided-stage] iframe")===window.__guideFrame && window.__guideFrame.contentWindow===window.__guideWindow && window.__guideReloads===0'), 'enlargement keeps the original iframe ' + id);
            if (before) {
              await waitFor(() => academic(`(() => {const c=window.unifiedAtlasScene.getCamera();return c.width===${before.camera.width} && c.height===${before.camera.height};})()`), 'academic restored layout');
              sameAcademicView(await academic(academicView), before, 'academic enlargement round trip ' + cycle + ' at ' + width + 'px');
              // Returning to a saved place from the enlarged viewport uses the
              // same conversion as the resize itself.
              await academic('(window.unifiedAtlasScene.restoreCamera(window.__guideEnlargedCamera),true)');
              sameAcademicView(await academic(academicView), before, 'academic saved enlarged camera at ' + width + 'px');
            }
            if(nativeFullscreen){
              const label=id+' at '+width+'px: delayed fullscreen exit';
              await waitFor(()=>page.evaluate('window.__heldFullscreenExit.ready && document.fullscreenElement===null'),label+' has completed its native exit');
              await click(page, '#reading-path a[href="#reading-check"]');
              await waitFor(()=>page.evaluate('location.hash==="#reading-check" && document.activeElement.id==="reading-check"'),label+' permits the next native action');
              const retained=await page.evaluate(`(async() => {
                window.__releaseFullscreenExit();
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                return {hash:location.hash,focus:document.activeElement.id,fullscreen:!!document.fullscreenElement,
                  nativeCalls:window.__heldFullscreenExit.calls,released:window.__heldFullscreenExit.released};
              })()`);
              assert.deepEqual(retained,{hash:'#reading-check',focus:'reading-check',fullscreen:false,nativeCalls:1,released:true},
                label+' preserves the next action focus after its continuation resumes');
            }
            if(checkExitFocus)fullscreenRestoreFocus.push({id,width,mode:nativeFullscreen?'native fullscreen':'inline fallback',delayedContinuationChecked:nativeFullscreen});
          } finally {
            if(nativeFullscreen)await page.evaluate('window.__cleanupFullscreenExit?.();true');
          }
        }
        if (before) {
          await page.evaluate(`(() => {
            const trace=window.__readingRevisitTrace=[];
            const describe=element=>({tag:element?.tagName||'',id:element?.id||'',
              revisit:element?.matches?.('[data-reading-revisit]')||false,
              expand:element?.matches?.('[data-guided-expand]')||false});
            const record=(kind,event)=>{
              trace.push({kind,trusted:event.isTrusted,at:Math.round(performance.now()),hash:location.hash,
                open:document.querySelector('#reading-steps')?.open,active:describe(document.activeElement),target:describe(event.target)});
              if(trace.length>24)trace.shift();
            };
            document.addEventListener('click',event=>{
              if(event.target.closest?.('[data-reading-revisit]'))record('revisit-click',event);
              if(event.target.closest?.('#reading-copy'))record('copy-click',event);
            },true);
            document.addEventListener('focusin',event=>{
              if(event.target.matches?.('#reading-path,#reading-check,#reading-copy,#reading-steps summary,[data-reading-revisit],[data-guided-expand],[data-guided-close]'))record('focus',event);
            },true);
            window.addEventListener('hashchange',event=>record('hashchange',event));
            return true;
          })()`);
          async function waitReadingRevisit(label) {
            try {
              await waitFor(() => page.evaluate('location.hash==="#reading-path" && document.activeElement.id==="reading-path" && document.querySelector("#reading-steps").open'), label);
            } catch (error) {
              const actual=await page.evaluate(`({hash:location.hash,stepsOpen:document.querySelector('#reading-steps')?.open,
                active:{tag:document.activeElement?.tagName,id:document.activeElement?.id,
                  revisit:document.activeElement?.matches?.('[data-reading-revisit]')||false},
                revisitHref:document.querySelector('[data-reading-revisit]')?.href,trace:window.__readingRevisitTrace})`)
                .catch(diagnosticError=>({diagnosticError:diagnosticError.message}));
              console.error('[check:reading-journey] REVISIT_FAILURE',JSON.stringify({id,width,label,...actual}));
              throw error;
            }
          }
          assert(await academic('(window.__readingRouteDocument=document,true)'));
          await click(page, '#reading-path a[href="#reading-check"]');
          await waitFor(() => page.evaluate('location.hash==="#reading-check" && document.activeElement.id==="reading-check"'), 'reading check receives focus');
          if (width===1280) {
            await page.cmd('Browser.grantPermissions', {origin:server.origin,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
            const label=id+' at '+width+'px: next control during native hashchange';
            try {
              await page.evaluate(`(() => {
                const pathUrl=new URL('#reading-path',location.href).href,checkUrl=new URL('#reading-check',location.href).href;
                const probe=window.__readingHashFocusProbe={armed:false,pathCount:0,count:0,pathEvent:null,event:null,after:null};
                let frame=0;
                const receive=event=>{
                  const metadata={trusted:event.isTrusted,newURL:event.newURL,href:location.href};
                  if(!probe.armed&&event.newURL===pathUrl){probe.pathCount++;probe.pathEvent=metadata;return;}
                  if(!probe.armed||event.newURL!==checkUrl)return;
                  probe.count++;probe.event=metadata;
                  if(probe.count!==1)return;
                  // Reproduce a reader moving to the next control before the
                  // page's bubbling hashchange listener handles this real event.
                  document.getElementById('reading-copy').focus({preventScroll:true});
                  probe.capturedFocus=document.activeElement.id;
                  frame=requestAnimationFrame(()=>{probe.after={hash:location.hash,focus:document.activeElement.id};});
                };
                window.__cleanupReadingHashFocus=()=>{
                  removeEventListener('hashchange',receive,true);cancelAnimationFrame(frame);
                  delete window.__readingHashFocusProbe;delete window.__cleanupReadingHashFocus;
                };
                addEventListener('hashchange',receive,true);
              })()`);
              // The fullscreen regression may already have reached reading-check.
              // Use the real revisit link and finish its event before arming.
              await click(page,'[data-reading-revisit]');
              await waitFor(()=>page.evaluate('window.__readingHashFocusProbe.pathEvent!==null'),label+' delivers the return navigation');
              await waitReadingRevisit(label+' returns to the reading path');
              const pathEvent=await page.evaluate('({count:window.__readingHashFocusProbe.pathCount,...window.__readingHashFocusProbe.pathEvent})');
              assert.deepEqual(pathEvent,{count:1,trusted:true,newURL:server.origin+'/library/'+id+'/#reading-path',href:server.origin+'/library/'+id+'/#reading-path'},
                label+' starts after one trusted return event');
              // Keep the later revisit test's closed-to-open transition intact.
              await click(page,'#reading-steps summary');
              await waitFor(()=>page.evaluate('location.hash==="#reading-path" && !document.querySelector("#reading-steps").open'),label+' closes the steps before leaving');
              await page.evaluate('window.__readingHashFocusProbe.armed=true;true');
              await click(page,'#reading-path a[href="#reading-check"]');
              await waitFor(()=>page.evaluate('window.__readingHashFocusProbe.after!==null'),label+' completes the event handlers');
              const moved=await page.evaluate('window.__readingHashFocusProbe');
              assert.equal(moved.count,1,label+' observes one native target event');
              assert.deepEqual(moved.event,{trusted:true,newURL:server.origin+'/library/'+id+'/#reading-check',href:server.origin+'/library/'+id+'/#reading-check'},
                label+' observes the actual navigation URL');
              assert.equal(moved.capturedFocus,'reading-copy',label+' moves to the next control in capture');
              assert.deepEqual(moved.after,{hash:'#reading-check',focus:'reading-copy'},label+' keeps that focus after bubbling');
              // Do not focus again: Enter must reach the control preserved above.
              await page.cmd('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r',unmodifiedText:'\r'});
              await page.cmd('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
              try {
                await waitFor(() => page.evaluate(`(() => {
                  const toast=document.querySelector('#lib-toast[role="status"]');
                  return toast?.getClientRects().length && toast.textContent.includes('リンクをコピーした');
                })()`), 'reading link copy succeeds');
              } catch (error) {
                const actual=await page.evaluate(`(async() => {
                  const describe=element=>element?{tag:element.tagName,id:element.id}:null;
                  const toast=document.getElementById('lib-toast'),rect=toast?.getBoundingClientRect(),style=toast?getComputedStyle(toast):null;
                  const result={path:location.pathname,hash:location.hash,documentFocused:document.hasFocus(),visibility:document.visibilityState,
                    active:describe(document.activeElement),fullscreen:describe(document.fullscreenElement),
                    toast:toast?{text:toast.textContent,hidden:toast.hidden,hiddenClass:toast.classList.contains('hidden'),
                      display:style.display,visibility:style.visibility,clientRects:toast.getClientRects().length,
                      rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height}}:null,
                    trace:(window.__readingRevisitTrace??[]).slice(-24),hashFocus:window.__readingHashFocusProbe};
                  try{const text=await navigator.clipboard.readText();result.clipboard={text:text.slice(0,500),length:text.length};}
                  catch(failure){result.clipboard={error:{name:failure.name,message:String(failure.message).slice(0,300)}};}
                  return result;
                })()`).catch(failure=>({diagnosticError:{name:failure.name,message:String(failure.message).slice(0,300)}}));
                console.error('[check:reading-journey] COPY_FAILURE',JSON.stringify({id,width,...actual}));
                throw error;
              }
              assert.equal(await page.evaluate('navigator.clipboard.readText()'), server.origin + '/library/26112201/#reading-path');
              hashchangeFocus.push({id,width,trusted:moved.event.trusted,nativeEvents:moved.count,target:new URL(moved.event.newURL).hash,focus:moved.after.focus,clipboardExact:true});
            } finally {
              await page.evaluate('window.__cleanupReadingHashFocus?.();true');
            }
          }
          await click(page, '[data-reading-revisit]');
          await waitReadingRevisit('revisit expands the reading steps');
          assert(await page.evaluate('document.querySelector("[data-guided-stage] iframe")===window.__guideFrame && window.__guideReloads===0'), 'revisit leaves the guide frame in place');
          assert(await academic('window.__readingRouteDocument===document'), 'revisit keeps the actual guide document');
          sameAcademicView(await academic(academicView),before,'revisit keeps the selected group and view at '+width+'px');
          await click(page, '#reading-steps summary');
          await waitFor(() => page.evaluate('location.hash==="#reading-path" && !document.querySelector("#reading-steps").open'), 'steps can be closed without leaving the reading anchor');
          await click(page, '[data-reading-revisit]');
          await waitReadingRevisit('revisit reopens and focuses the current reading anchor');
        }
        if (academicSession) {
          await page.cmd('Target.detachFromTarget', {sessionId:academicSession});
          academicSession = null;
        }
      }
      for (const id of ['26112101','26112201','26120301','26120302','26111901']) {
        await go(page, '/library/'+id+'/');
        const path = await page.evaluate(`(() => {
          const intro=document.querySelector('#reading-path'),check=document.querySelector('#reading-check');
          return {steps:[...intro.querySelectorAll('#reading-steps ol li')].map(li=>li.textContent.trim()),
            start:intro.querySelector('p').textContent.trim(),answer:check.querySelector('p').textContent.trim(),
            sources:[...check.querySelectorAll(':scope > ul a[target="_blank"]')].map(a=>a.href),
            bibliography:[...check.querySelectorAll(':scope > ul a[href^="#reference-"]')].map(a=>({href:a.getAttribute('href'),found:!!document.querySelector(a.getAttribute('href'))})),
            related:!!check.querySelector('nav[aria-label="別の作品で確かめる"]')};
        })()`);
        assert(path.start && path.steps.length>=3 && path.steps.every(Boolean) && path.answer, id + ': reading path and check have work-specific content');
        assert(path.sources.length && path.sources.every(url=>url.startsWith('https://')), id + ': reading sources are available');
        assert(path.bibliography.every(link=>link.found), id + ': entry bibliography links reach their records');
        assert.equal(path.related,true,id + ': related reading is present where the work has a counterpart');
        if(id==='26120301'){
          const label=id+' at '+width+'px: bibliography anchor';
          await click(page,'#reading-check a[href="#reference-feel"]');
          await waitFor(()=>page.evaluate('location.hash==="#reference-feel"'),label+' reaches its reference');
          const reference=await page.evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
            const card=document.getElementById('reference-feel').getBoundingClientRect();
            const header=document.querySelector('header').getBoundingClientRect();
            resolve({top:card.top,bottom:card.bottom,height:card.height,headerBottom:header.bottom,viewportHeight:innerHeight});
          })))`);
          assert(reference.height>0&&reference.top>=Math.max(0,reference.headerBottom)&&reference.bottom<=reference.viewportHeight,
            label+' keeps the whole reference card below the sticky header: '+JSON.stringify(reference));
        }
      }
      await click(page, '#reading-check nav a[href="/library/26120301/#reading-path"]');
      await waitFor(() => page.evaluate(`location.pathname==='/library/26120301/' && location.hash==='#reading-path' &&
        document.readyState==='complete' && document.activeElement.id==='reading-path' &&
        document.querySelector('#reading-steps').open`), 'related reading loads the Time Atlas at its expanded reading steps');
      await go(page, '/');
      await click(page, '#s3');
      for (const [control, label] of [['readHierarchy','階層'],['readConnection','連関']]) {
        await click(page, '#'+control);
        assert.equal(await page.evaluate('document.getElementById("picked").textContent'), label);
      }
      assert(await page.evaluate(`document.querySelector('#readTime').hash==='#topic-26120301' && document.getElementById('topic-26120301').closest('article').querySelector('a[href="/library/26120301/"]').target==='_blank'`));
      await go(page, '/library/26120301/');
      for (const label of ['測定した間隔','感じた長さ']) {
        await waitFor(()=>page.evaluate(`!!document.querySelector('.we-terms [data-node]')`),'time entry');
        const uuid = await page.evaluate(`Array.from(document.querySelectorAll('.we-terms [data-node]')).find(b=>b.textContent.trim()===${JSON.stringify(label)}).dataset.node`);
        await click(page, '.we-terms [data-node="'+uuid+'"]');
        await click(page, '[data-work-entry] a[data-entry-reader]');
        await waitFor(()=>page.evaluate(`document.querySelector('#time-return span').textContent.endsWith(${JSON.stringify(label)})`),'time guide receives '+label);
        await click(page, '#time-return button');
        assert.equal(await page.evaluate('document.activeElement.dataset.node'),uuid);
      }
      for (const id of ["26111901","26112101","26112201","26120302","26120901","26121101","26122001","26122002","26122003","26122004","26122005","26123001","26123002"]) {
        await go(page,'/library/'+id+'/');
        const controls = await page.evaluate(`Array.from(document.querySelectorAll('.we-terms button[data-node],button[data-case],button[data-original-id]'), b=>{
          const attr=b.hasAttribute('data-original-id')?'data-original-id':b.hasAttribute('data-node')?'data-node':'data-case';
          return ['button['+attr+'='+JSON.stringify(b.getAttribute(attr))+']',b.textContent.trim()];
        })`);
        assert(controls.length>=2, id+' has selectable entry terms');
        for(const [selector,label] of controls){
          await click(page,selector);
          await click(page,'a[data-entry-reader]');
          await waitFor(()=>page.evaluate(`document.querySelector('[data-original] [role=status]').textContent===${JSON.stringify('原図 ｜ '+label)} && !!document.querySelector('[data-original] svg [data-pick]')`),id+' original: '+label);
          assert(await page.evaluate(`document.querySelector('[data-original] svg').getBoundingClientRect().width>0 && document.documentElement.scrollWidth<=innerWidth`),id+' original fits');
          await click(page,'[data-original] [data-scale]');
          assert.equal(await page.evaluate(`document.querySelector('[data-original] [data-scale]').textContent`),'選択に寄る');
          await click(page,'[data-original] [data-back]');
          assert(await page.evaluate(`document.activeElement===document.querySelector(${JSON.stringify(selector)}) && document.activeElement.getAttribute('aria-pressed')==='true'`),id+' return '+label);
        }
        console.log('original round trips',width,id,controls.length);
      }
      await checkAtlasControls({page,width,go,click});
      await checkReadingState({page,width,go,click});
      // A consistent legend is available in each hosted reader, without
      // replacing its own diagram or work-specific guidance.
      const legendHeadings = ['この図の範囲','軸と配置','点と形','線と方向','名前と文字','今の選択','図と解説の対応','根拠と整理','操作方法'];
      const legendSamples = {
        '26111901': ['cause','observation','causal','future-review'],
        '26112101': ['operation-group','phenomenon','axis','control'],
        '26112201': ['source','target','relay','observe','method'],
        '26120301': ['scene','question','concept','position','history','comparison','source-link'],
        '26120302': ['company','member','ownership','procedure','reference'],
      };
      // Canvas has no per-line DOM. Record styles only when the two original
      // readers actually stroke a path, keeping the native paint call intact.
      const canvasStyleProbe = await page.cmd('Page.addScriptToEvaluateOnNewDocument', {source:`(() => {
        if (!['/library/26111901/read/','/library/26112101/read/'].includes(location.pathname)) return;
        const prototype=CanvasRenderingContext2D.prototype, stroke=prototype.stroke;
        const styles=window.__readerStrokeStyles=new Set();
        prototype.stroke=function(...args) {
          styles.add(this.strokeStyle.toString().toLowerCase()+'|'+this.getLineDash().join(' '));
          return Reflect.apply(stroke,this,args);
        };
      })()`});
      const legendLine = {
        '26111901': { 'causal': 'canvas', 'future-review': 'canvas' },
        '26112101': { 'axis': 'canvas', 'control': 'canvas' },
        '26112201': { 'observe': '#unified-scene g[data-object="edge"] > line:nth-of-type(2)', 'method': '#unified-scene g[data-object="edge"] > line:nth-of-type(2)' },
        '26120301': { 'comparison': '#map g > path[stroke-dasharray]', 'source-link': '#map g > path[stroke-dasharray]' },
        '26120302': {
          'ownership': '#plot g[data-edge="mk_m"] > polyline:first-child',
          'procedure': '#plot g[data-edge="p38_after"] > polyline:first-child',
          'reference': '#plot g[data-edge="n38_role"] > polyline:first-child',
        },
      };
      const legendMark = {
        '26120301': {
          scene: '#map g[data-point] > polygon[points]',
          question: '#map g[data-point] > circle[stroke]',
          concept: '#map g[data-point] > circle[stroke]',
          position: '#map g[data-point] > polygon[points]',
          history: '#map g[data-point] > polygon[points]',
        },
        '26120302': {
          company: '#plot g[data-key="mk_corp"] > ellipse:first-child',
          member: '#plot g[data-key="mk_member"] > circle:first-child',
        },
      };
      const markKey = `el=>{
        const style=getComputedStyle(el);
        return [el.localName,el.points?.numberOfItems||0,style.fill,parseFloat(style.strokeWidth)>0?style.stroke:'none'].join('|');
      }`;
      const liveStrokes = (selector) => page.evaluate(`(() => {
        if (${JSON.stringify(selector)}==='canvas') return [...(window.__readerStrokeStyles || [])];
        return [...document.querySelectorAll(${JSON.stringify(selector)})]
          .filter(el=>el.getClientRects().length && el.getTotalLength()>0)
          .map(el=>el.getAttribute('stroke').toLowerCase()+'|'+(el.getAttribute('stroke-dasharray')||'').replace(/^none$/,''));
      })()`);
      const companyView = (edgeId='i35_keep', pointId='') => page.evaluate(`(() => {
        const scene=document.querySelector('#plot');
        const line=scene?.querySelector('g[data-edge="'+${JSON.stringify(edgeId)}+'"] > polyline:first-child');
        if (!line) return null;
        const point=scene.querySelector('g[data-key="'+${JSON.stringify(pointId)}+'"]:not([data-world-label])')?.firstElementChild;
        const label=scene.querySelector('g[data-world-label][data-key="'+${JSON.stringify(pointId)}+'"]');
        const frame=scene.getBoundingClientRect();
        const bounds=el=>{
          const rect=el?.getBoundingClientRect();
          if (!rect || (!rect.width && !rect.height)) return null;
          return [rect.left-frame.left,rect.top-frame.top,rect.right-frame.left,rect.bottom-frame.top]
            .map(value=>Math.round(value*1000)/1000);
        };
        const fits=box=>!!box && box[0]>=0 && box[1]>=0 && box[2]<=frame.width && box[3]<=frame.height;
        const lineBox=bounds(line), pointBox=bounds(point), labelBox=bounds(label);
        const selection=document.querySelector('#pick');
        return { ...window.structureDiagnostics.snapshot(), points:line.getAttribute('points'),
          length:line.getTotalLength(), inside:fits(lineBox), pointInside:fits(pointBox), labelInside:fits(labelBox),
          boxes:{line:lineBox,point:pointBox,label:labelBox,diagram:[frame.width,frame.height]},
          reading:selection.hidden ? '' : selection.textContent, explanation:document.querySelector('#body').textContent };
      })()`);
      for (const id of ['26111901','26112101','26112201','26120301','26120302']) {
        await go(page, '/library/'+id+'/read/');
        if (id==='26112101') {
          // Draw the control relation as well as the overview already painted.
          await page.evaluate(`(() => {
            const select=document.querySelector('#topic');
            select.value='loop_drying';
            select.dispatchEvent(new Event('change', {bubbles:true}));
          })()`);
        } else if (id==='26120301') {
          await click(page, '#all');
          await page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
        }
        const liveLegendLines = new Map();
        for (const selector of new Set(Object.values(legendLine[id]))) {
          liveLegendLines.set(selector, await waitFor(async () => {
            const strokes=await liveStrokes(selector);
            return strokes.length && new Set(strokes);
          }, 'live lines from '+id+' '+selector));
        }
        const liveLegendMarks = {};
        for (const [sample,selector] of Object.entries(legendMark[id]||{})) {
          liveLegendMarks[sample] = await waitFor(async () => {
            const marks=await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map(${markKey})`);
            return marks.length && new Set(marks);
          }, 'live marks from '+id+' '+sample);
        }
        let companyBeforeLegend;
        if (id === '26120302') {
          const whole = await waitFor(companyView, 'company law overview drawn');
          const questionControl = '#macro-views [data-filter="帰属"]';
          const questionLine = () => companyView('mk_m');
          const questionPressed = selector => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-pressed')==='true'`);
          const wholeQuestionLine = await questionLine();
          await click(page, questionControl);
          const question = await questionLine();
          assert.equal(question.selection, '', 'company question is active without selecting an individual mark');
          assert(await questionPressed(questionControl), 'company ownership question is active');
          assert.equal(question.points, wholeQuestionLine.points, 'choosing a question keeps its lines in place');
          await click(page, '#focus-selection');
          const focusedQuestion = await questionLine();
          assert.equal(focusedQuestion.selection, '', 'company question fit keeps the question-level selection');
          assert(await questionPressed(questionControl), 'company question fit keeps the ownership question active');
          assert.notEqual(focusedQuestion.points, question.points, 'company question fit reframes the route');
          assert(focusedQuestion.inside, 'company question fit keeps the ownership line in the diagram');
          await click(page, '#clear-selection');
          const clearedQuestion = await questionLine();
          assert(await questionPressed('#macro-views [data-filter="全関係"]'), 'company clear restores all relations');
          assert.deepEqual(clearedQuestion.camera, focusedQuestion.camera, 'company clearing a question keeps the current camera');
          assert.equal(clearedQuestion.points, focusedQuestion.points, 'company clearing a question leaves the line in place');
          assert(await page.evaluate(`document.querySelector('#clear-selection').disabled &&
            document.querySelector('#focus-selection').disabled`), 'company question actions are unavailable after clear');
          await click(page, '#fit-scene');
          assert.deepEqual(await companyView(), whole, 'company whole view restores the original view after reading a question');
          const selectCompanyLine = () => page.evaluate(`(() => {
            const select=document.querySelector('#macro-rel');
            select.value='i35_keep';
            select.dispatchEvent(new Event('change', {bubbles:true}));
          })()`);
          await selectCompanyLine();
          const selected = await companyView();
          assert.equal(selected.selection, 'i35_keep');
          assert(selected.reading.length > 0 && selected.explanation !== whole.explanation, 'company selection changes the reading');
          assert.deepEqual(selected.camera, whole.camera, 'company selection leaves the overview camera');
          assert.equal(selected.points, whole.points, 'company selection leaves the line in place');
          await click(page, '#focus-selection');
          const closeUp = await companyView();
          assert.equal(closeUp.selection, selected.selection, 'company close-up keeps the chosen relation');
          assert.equal(closeUp.reading, selected.reading, 'company close-up keeps the reading');
          assert(closeUp.length > selected.length && closeUp.inside, 'company close-up enlarges the chosen line and fits it on the diagram');
          await click(page, '#clear-selection');
          const cleared = await companyView();
          assert.equal(cleared.selection, '', 'company clear ends the selected relation');
          assert.equal(cleared.reading, '', 'company clear removes the selected reading');
          assert.deepEqual(cleared.camera, closeUp.camera, 'company clear keeps the current camera');
          assert.equal(cleared.points, closeUp.points, 'company clear leaves the line in place');
          assert(await page.evaluate(`document.querySelector('#clear-selection').disabled &&
            document.querySelector('#focus-selection').disabled`), 'company selection actions are unavailable without a selection');
          await selectCompanyLine();
          await click(page, '#fit-scene');
          const fitted = await companyView();
          assert.deepEqual(fitted, selected, 'company whole view restores the framing and keeps the reading');
          await click(page, '#focus-selection');
          companyBeforeLegend = await companyView();
        }
        await click(page, '#atlas-common-legend');
        await waitFor(() => page.evaluate('document.getElementById("atlas-common-legend-dialog").open'), 'legend opens ' + id);
        const legend = await page.evaluate(`(() => {
          const d=document.getElementById('atlas-common-legend-dialog'),r=d.getBoundingClientRect();
          const header=d.querySelector('.atlas-legend-head');
          const samples=[...d.querySelectorAll('li[data-legend-sample]')];
          return {headings:[...d.querySelectorAll('h3')].map(h=>h.textContent),
            body:[...d.querySelectorAll('.atlas-legend-section p')].every(p=>p.textContent.trim().length>0),
            fits:r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1,
            samples:samples.map(sample=>sample.dataset.legendSample),
            strokes:Object.fromEntries(samples.map(sample=>[sample.dataset.legendSample,
              [...sample.querySelectorAll('svg > line')].map(el=>
                el.getAttribute('stroke').toLowerCase()+'|'+(el.getAttribute('stroke-dasharray')||'').replace(/^none$/,''))])),
            marks:Object.fromEntries(samples.map(sample=>[sample.dataset.legendSample,
              [...sample.querySelectorAll('svg > :is(circle,ellipse,polygon,rect)')].map(${markKey})])),
            samplesFit:d.scrollWidth<=d.clientWidth+1&&samples.every(sample=>{
              const glyph=sample.querySelector('svg'), caption=sample.querySelector('span');
              const headerBottom=header.getBoundingClientRect().bottom;
              d.scrollTop+=sample.getBoundingClientRect().top-headerBottom-2;
              const row=sample.getBoundingClientRect(), icon=glyph?.getBoundingClientRect();
              return row.left>=r.left && row.right<=r.right+1 && row.top>=headerBottom-1 && row.bottom<=r.bottom+1 &&
                icon?.width>=20 && icon?.height>=12 && glyph.childElementCount>0 &&
                glyph.getAttribute('aria-hidden')==='true' && caption?.textContent.trim() &&
                parseFloat(getComputedStyle(caption).fontSize)>=12 && caption.scrollWidth<=caption.clientWidth+1;
            }),
            link:d.querySelector('a').getAttribute('href')};
        })()`);
        assert.deepEqual(legend.headings, legendHeadings, id + ': common order');
        assert(legend.body && legend.fits, id + ': legend content and bounds at ' + width + 'px');
        assert.deepEqual(legend.samples, legendSamples[id], id + ': the work has its own visual samples');
        assert(legend.samplesFit, id + ': legend samples and captions fit at ' + width + 'px');
        for (const [sample,selector] of Object.entries(legendLine[id])) {
          const live = liveLegendLines.get(selector);
          assert(legend.strokes[sample].some(stroke=>live.has(stroke)), id + ': sample ' + sample + ' matches a rendered line');
        }
        for (const [sample,live] of Object.entries(liveLegendMarks)) {
          assert(legend.marks[sample].length && legend.marks[sample].every(mark=>live.has(mark)),
            id + ': sample ' + sample + ' matches a rendered shape');
        }
        assert.equal(legend.link, '/library/'+id+'/#work-notes');
        await click(page, '#atlas-common-legend-close');
        await waitFor(() => page.evaluate('!document.getElementById("atlas-common-legend-dialog").open && document.activeElement.id==="atlas-common-legend"'), 'legend close restores focus ' + id);
        if (companyBeforeLegend) {
          assert.deepEqual(await companyView(), companyBeforeLegend, 'company legend keeps the chosen reading and close-up');
          for (const [route,edge,point] of [
            ['focus_l22_rShareRead','l22_rShareShow','l22_rShareRoll'],
            ['focus_l21_fCharter','l21_fInclude','l21_fRequired'],
          ]) {
            const current = () => companyView(edge,point);
            await page.evaluate(`window.structureDiagnostics.setRoute(${JSON.stringify(route)})`);
            const whole = await waitFor(current, 'company local diagram ' + route);
            assert.equal(whole.routeId, route);
            await page.evaluate(`window.structureDiagnostics.setSelection(${JSON.stringify(edge)})`);
            const selected = await current();
            assert.equal(selected.selection, edge);
            assert.equal(selected.points, whole.points, route + ': choosing a line keeps its position');
            await page.evaluate(`(() => {
              const button=document.querySelector('#focus-selection');
              window.__companyFocusClick=null;
              button.addEventListener('click', event=>{
                window.__companyFocusClick={isTrusted:event.isTrusted, active:document.activeElement?.id, disabled:button.disabled};
              }, {capture:true,once:true});
            })()`);
            let focused;
            try {
              await click(page, '#focus-selection');
              const activation = await waitFor(() => page.evaluate('window.__companyFocusClick'), route + ': native close-up click', 3000);
              assert(activation.isTrusted, route + ': Enter dispatches a trusted close-up click');
              focused = await current();
              assert(focused.length > selected.length, `${route} at ${width}px: line length after close-up ${focused.length} must exceed ${selected.length}`);
              assert(focused.inside, `${route} at ${width}px: line ${focused.boxes.line} must fit in ${focused.boxes.diagram}`);
              assert(focused.pointInside, `${route} at ${width}px: end marker ${focused.boxes.point} must fit in ${focused.boxes.diagram}`);
              assert.equal(focused.reading, selected.reading, route + ': enlarged line keeps its reading');
            } catch (error) {
              const details = view => view && {camera:view.camera,selection:view.selection,boxes:view.boxes,length:view.length};
              const input = await page.evaluate(`({
                active:document.activeElement?.id||document.activeElement?.localName,
                disabled:document.querySelector('#focus-selection')?.disabled,
                click:window.__companyFocusClick
              })`);
              console.log('[reading-journey] company close-up ' + JSON.stringify({
                width,route,input,selected:details(selected),focused:details(focused ?? await current()),
              }));
              throw error;
            }
            await click(page, '#clear-selection');
            const cleared = await current();
            assert.equal(cleared.selection, '', route + ': clear ends the selection');
            assert.equal(cleared.points, focused.points, route + ': clear keeps the current view');
            await click(page, '#fit-scene');
            assert.deepEqual(await current(), whole, route + ': whole view restores the local framing');
            if (point==='l22_rShareRoll') {
              await page.evaluate(`window.structureDiagnostics.setSelection(${JSON.stringify(point)})`);
              await click(page, '#focus-selection');
              const focusedPoint = await current();
              assert.equal(focusedPoint.selection, point, route + ': the point stays selected');
              assert(focusedPoint.camera.zoom > whole.camera.zoom, route + ': the selected point is enlarged');
              assert(focusedPoint.pointInside, `${route} at ${width}px: enlarged marker ${focusedPoint.boxes.point} must fit in ${focusedPoint.boxes.diagram}`);
              assert(focusedPoint.labelInside, `${route} at ${width}px: name ${focusedPoint.boxes.label} must fit in ${focusedPoint.boxes.diagram}`);
            }
          }
        }
      }
      await page.cmd('Page.removeScriptToEvaluateOnNewDocument', canvasStyleProbe);

      // Save the current company-law edition through its work page and run the
      // downloaded bytes from a local file, where site-relative links cannot work.
      const companyPresentation = () => page.evaluate(`(() => {
        const legend=document.querySelector('#atlas-common-legend-dialog').cloneNode(true);
        legend.querySelector('.atlas-legend-footer a').removeAttribute('href');
        // Allow exactly the background substitutions used by the live reader.
        // Preserve all sample meanings, geometry, line styling and ink hues.
        const hosted=!!document.querySelector('[data-reader-theme]');
        const samples=[...legend.querySelectorAll('.atlas-legend-samples svg')];
        const visible=[...document.querySelectorAll('#atlas-common-legend-dialog .atlas-legend-samples svg')];
        const company=legend.querySelector('[data-legend-sample="company"] ellipse');
        const palette={hosted, backgrounds:visible.map(e=>getComputedStyle(e).backgroundColor),
          companyFill:company.getAttribute('fill').toLowerCase()};
        for(const svg of samples){
          // Normalize only the expected diagram background, not arbitrary styles.
          if(svg.getAttribute('style')===(hosted?'background:#000000':'background:#0d191b'))
            svg.setAttribute('style','background:#0d191b');
          for(const mark of svg.querySelectorAll('[fill],[stroke]'))for(const attr of ['fill','stroke']){
            const value=mark.getAttribute(attr);
            if(value&&/^#[0-9a-f]{6}$/i.test(value))mark.setAttribute(attr,value.toLowerCase());
          }
        }
        if(hosted&&company.getAttribute('fill')==='#000000')company.setAttribute('fill','#102124');
        return {palette, legend:legend.innerHTML, controls:['clear-selection','focus-selection','fit-scene','home']
          .map(id=>document.getElementById(id).textContent)};
      })()`);
      const hostedCompany = await companyPresentation();
      assert.deepEqual(hostedCompany.palette,{
        hosted:true,backgrounds:Array(5).fill('rgb(0, 0, 0)'),companyFill:'#000000',
      },'live company legend uses pure black without changing ink');
      const {palette:hostedPalette,...hostedMeaning}=hostedCompany;
      const companyPath = '/library/26120302/';
      const workUrl = 'https://3dsl.jp' + companyPath;
      const downloadSelector = `a[download][href="${companyPath}atlas.bin"]`;
      await go(page, companyPath);
      const filename = await page.evaluate(`document.querySelector(${JSON.stringify(downloadSelector)}).download`);
      const oldDownloads = new Set(await readdir(page.downloads));
      await click(page, downloadSelector);
      const download = await waitFor(async () => (await readdir(page.downloads)).find(name =>
        !oldDownloads.has(name) && /^[0-9a-f-]{36}$/i.test(name)), 'company-law HTML attachment');
      const localPath = join(page.downloads, filename);
      await rename(join(page.downloads, download), localPath);
      const saved = await readFile(localPath, 'utf8');
      const rawCompany = await readFile(new URL('../../src/works/company-law/atlas.html', import.meta.url), 'utf8');
      const inlineJson = (html,id) => html.match(new RegExp('<script id="'+id+'" type="application/json">([^<]+)</script>'))[1];
      assert.equal(inlineJson(saved,'model'), inlineJson(rawCompany,'model'), 'company-law download preserves the embedded 3DSS');
      assert.equal(inlineJson(saved,'detailed-html'), inlineJson(rawCompany,'detailed-html'), 'company-law download preserves the standalone detail reader');
      assert.doesNotMatch(saved, /googlesyndication\.com|google-adsense-account|data-3dsl-ad-slot/, 'company-law download is ad-free');
      const modelMeta = JSON.parse(inlineJson(saved,'model')).document_meta;
      assert.equal(filename, 'Company_Law_' + modelMeta.version.replaceAll('.', '_') + '.html');
      const fileUrl = pathToFileURL(localPath).href;
      await page.cmd('Page.navigate', {url:fileUrl});
      await waitFor(() => page.evaluate(`location.href===${JSON.stringify(fileUrl)} && document.readyState==='complete' &&
        !!window.structureDiagnostics && !!document.querySelector('#plot polyline')`), 'company-law local HTML draws');
      const {palette:fixedPalette,...fixedMeaning}=await companyPresentation();
      assert.deepEqual(fixedPalette,{
        hosted:false,backgrounds:Array(5).fill('rgb(13, 25, 27)'),companyFill:'#102124',
      },'fixed company legend keeps its original palette');
      assert.deepEqual(fixedMeaning,hostedMeaning,'fixed and live company legend meanings, geometry, ink colors and operation labels match');
      const savedInfo = await page.evaluate(`(() => {
        const info=document.querySelector('#atlas-saved-info');
        return {text:info.textContent, date:info.querySelector('time').dateTime, latest:info.querySelector('a').href,
          notes:document.querySelector('#atlas-common-legend-dialog .atlas-legend-footer a').href};
      })()`);
      assert(savedInfo.text.includes(modelMeta.document_title) && savedInfo.text.includes(modelMeta.version), 'saved company-law edition is identified');
      assert.equal(savedInfo.date, modelMeta.revised_at.slice(0,10));
      assert.equal(savedInfo.latest, workUrl);
      assert.equal(savedInfo.notes, workUrl + '#work-notes');
      await click(page, '#atlas-common-legend');
      await waitFor(() => page.evaluate('document.querySelector("#atlas-common-legend-dialog").open'), 'local company-law legend opens');
      await page.evaluate(`(() => {
        window.__savedLegendClosed=false;
        document.querySelector('#atlas-common-legend-dialog').addEventListener('close',()=>{
          window.__savedLegendClosed=true;
        },{once:true});
      })()`);
      await click(page, '#atlas-common-legend-close');
      // The close event is queued after close() restores native focus. Await its
      // application handler as well before moving focus to the next control.
      await waitFor(() => page.evaluate('window.__savedLegendClosed && !document.querySelector("#atlas-common-legend-dialog").open && document.activeElement.id==="atlas-common-legend"'), 'local company-law legend restores focus');
      await page.evaluate(`(() => {
        window.__savedQuestionClick=null;
        document.querySelector('#macro-views [data-filter="帰属"]').addEventListener('click',event=>{
          window.__savedQuestionClick={isTrusted:event.isTrusted,active:document.activeElement?.id};
        },{capture:true,once:true});
      })()`);
      try {
        await click(page, '#macro-views [data-filter="帰属"]');
        const activation=await waitFor(()=>page.evaluate('window.__savedQuestionClick'),'saved question receives native Enter at '+width+'px');
        assert(activation.isTrusted,'saved question receives a trusted click');
        await waitFor(() => page.evaluate(`document.querySelector('#macro-views [data-filter="帰属"]').getAttribute('aria-pressed')==='true' &&
          !document.querySelector('#focus-selection').disabled`), 'saved company-law question chosen at '+width+'px');
      } catch (error) {
        console.log('[reading-journey] saved company question '+JSON.stringify({width,state:await page.evaluate(`({
          click:window.__savedQuestionClick,closed:window.__savedLegendClosed,
          dialog:document.querySelector('#atlas-common-legend-dialog').open,active:document.activeElement?.outerHTML,
          pressed:document.querySelector('#macro-views [data-filter="帰属"]').getAttribute('aria-pressed'),
          disabled:document.querySelector('#focus-selection').disabled,reading:window.structureDiagnostics.snapshot()
        })`)}));
        throw error;
      }
      const savedWhole = await companyView('mk_m');
      await click(page, '#focus-selection');
      await waitFor(async () => (await companyView('mk_m')).points !== savedWhole.points, 'saved company-law question close-up');
      await click(page, '#clear-selection');
      await waitFor(() => page.evaluate('document.querySelector("#focus-selection").disabled'), 'saved company-law question cleared');
      await click(page, '#fit-scene');
      await waitFor(async () => (await companyView('mk_m')).points === savedWhole.points, 'saved company-law whole framing');
      await click(page, '#detail');
      await waitFor(() => page.evaluate('!!document.querySelector("#frame-slot iframe")?.contentWindow?.wholeDiagnostics'), 'saved company-law detail reader');
      await click(page, '#back');
      await waitFor(() => page.evaluate('document.querySelector("#detailed").hidden'), 'saved company-law returns from detail');

      await go(page, '/library/');
      assert.equal(await page.evaluate('document.querySelector("[data-library-id=\\\"26112201\\\"] [data-preview-frame]").getAttribute("data-preview-frame")'), '135', 'academic overview frame');
      // Fit the current-time branch before switching to the length branch.
      await go(page, '/library/26120301/read/');
      await waitFor(() => page.evaluate('!!document.querySelector("#map [data-point]")'), 'Time Atlas map draws');
      const timeReference = await page.evaluate('snapshot()');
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
      const timeView = () => page.evaluate(`(() => {
        const points=['len13','felt22'].map(id=>{
          const dot=document.querySelector('#map [data-point="'+id+'"][transform^="translate("]');
          if(!dot) return null;
          const {e,f}=dot.transform.baseVal.getItem(0).matrix;
          return [e,f];
        });
        return {camera:snapshot(),reading:{layer,selected,inspection:coreInspection,title:document.querySelector('#panel h2').textContent},points};
      })()`);
      const timePaint = () => page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
      const initialTimeView = await timeView();
      assert(await page.evaluate(`(() => {
        const map=document.querySelector('#map');map.scrollIntoView({block:'center'});map.focus();return document.activeElement===map;
      })()`), 'Time Atlas map can receive camera keys');
      for (const [key,code,modifiers] of [['ArrowRight',39,0],['ArrowUp',38,0],['ArrowLeft',37,8],['=',187,0]]) {
        const event = {key,code:key==='='?'Equal':key,windowsVirtualKeyCode:code,modifiers};
        await page.cmd('Input.dispatchKeyEvent', {type:'keyDown',...event});
        await page.cmd('Input.dispatchKeyEvent', {type:'keyUp',...event});
      }
      await waitFor(async () => {
        const view=await timeView(), camera=view.camera, old=initialTimeView.camera;
        return camera.yaw!==old.yaw && camera.pitch!==old.pitch && camera.scale>old.scale && camera.pan[0]!==old.pan[0];
      }, 'Time Atlas rotated, zoomed and moved with the chosen point');
      await timePaint();
      const timeBefore = await timeView();
      const timeViewport = ({width,height}) => Math.min(width/timeReference.width,height/timeReference.height);
      function sameTimeView(current,expected,label) {
        const a=current.camera,b=expected.camera,ratio=timeViewport(a)/timeViewport(b);
        const near = (actual,wanted,part) => assert(Math.abs(actual-wanted)<=1e-8*Math.max(1,Math.abs(wanted)), label + ': ' + part);
        assert.deepEqual(current.reading,expected.reading,label + ': reading position');
        for (const key of ['yaw','pitch','roll']) near(a[key],b[key],key);
        for (const key of ['scale','globalScale']) near(a[key],b[key]*ratio,key);
        a.target.forEach((value,i)=>near(value,b.target[i],'target '+i));
        a.pan.forEach((value,i)=>near(value,b.pan[i]*ratio,'pan '+i));
        for (const [i,coordinates] of current.points.entries()) {
          assert(coordinates && expected.points[i],label + ': marker exists');
          for (const [j,key] of ['width','height'].entries()) {
            assert(Math.abs((coordinates[j]-a[key]/2)-(expected.points[i][j]-b[key]/2)*ratio)<=.05,
              label + ': projected marker '+i+' '+key);
          }
        }
      }
      async function resizeTime(w,h,old) {
        await page.cmd('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:width===360});
        await waitFor(() => page.evaluate(`(() => {
          const {width,height}=snapshot(),r=document.querySelector('#map').getBoundingClientRect();
          return Math.abs(width-r.width)<.5 && Math.abs(height-r.height)<.5 &&
            (width!==${old.width} || height!==${old.height});
        })()`), 'Time Atlas responds to viewport ' + w + '×' + h);
        await timePaint();
        return timeView();
      }
      for (let cycle=0;cycle<2;cycle++) {
        const changed=await resizeTime(width===360?640:580,660,timeBefore.camera);
        sameTimeView(changed,timeBefore,'Time Atlas resized at '+width+'px, cycle '+cycle);
        const returned=await resizeTime(width,800,changed.camera);
        sameTimeView(returned,timeBefore,'Time Atlas resize round trip at '+width+'px, cycle '+cycle);
      }
      const changed=await resizeTime(width===360?640:580,660,timeBefore.camera);
      await click(page, '#panel [data-core-fit="branch"]');
      await waitFor(() => page.evaluate('!!coreCamera'), 'Time Atlas saves its reading place at the resized viewport');
      await timePaint();
      assert.notEqual((await timeView()).camera.scale,changed.camera.scale,'Time Atlas branch fit changes scale');
      await resizeTime(width,800,changed.camera);
      await click(page, '#panel [data-core-fit="back"]');
      await waitFor(() => page.evaluate('coreCamera===null'), 'Time Atlas returns from the branch fit');
      await timePaint();
      sameTimeView(await timeView(),timeBefore,'Time Atlas restores a reading place saved at another viewport');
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
      // A second work must retain the original list, including its expanded name index.
      await go(page, '/library/');
      assert(await page.evaluate(`(() => {
        const view = document.getElementById('library-view');
        if (view.value !== 'full') return false;
        view.value = 'compact';
        view.dispatchEvent(new Event('change'));
        return getComputedStyle(document.getElementById('cards')).display === 'grid' &&
          document.documentElement.scrollWidth <= innerWidth;
      })()`), 'explore fits viewport');
      await page.evaluate(`(() => {
        const q = document.getElementById('search');
        q.value = '因果'; q.dispatchEvent(new Event('input'));
        document.getElementById('work-index').open = true;
      })()`);
      await click(page, '#work-index a[href="/library/26111901/"]');
      await waitFor(() => page.evaluate('location.pathname==="/library/26111901/" && document.readyState==="complete"'), 'index to first work');
      const firstList = await page.evaluate('new URLSearchParams(location.search).get("list")');
      assert.equal(new URLSearchParams(firstList).get('q'), '因果');
      assert.equal(new URLSearchParams(firstList).get('index'), '1');
      await click(page, '#reading-check a[href^="/library/26120301/"]');
      await waitFor(() => page.evaluate('location.pathname==="/library/26120301/" && document.readyState==="complete"'), 'related work');
      assert.equal(await page.evaluate('location.hash'), '#reading-path');
      assert.equal(await page.evaluate('new URLSearchParams(location.search).get("list")'), firstList);
      assert.equal(await page.evaluate('document.querySelector("[data-library-return]").textContent'), '検索結果に戻る');
      assert(await page.evaluate(`(() => {
        const footer = document.querySelector('footer a[href^="/library/?"]');
        return footer?.href === document.querySelector('[data-library-return]').href &&
          footer.parentElement.scrollWidth <= footer.parentElement.clientWidth;
      })()`), 'footer preserves search and fits without horizontal scrolling');
      await click(page, 'footer a[href^="/library/?"]');
      await waitFor(() => page.evaluate('location.pathname==="/library/" && document.readyState==="complete" && document.getElementById("work-index").open && document.getElementById("search").value==="因果"'), 'list restored after related work');

      assert(await page.evaluate(`document.getElementById('library-view').value === 'compact' &&
        document.getElementById('cards').classList.contains('compact')`), 'explore survives related reading');
      const workId = '26111901';
      const workPath = `/library/${workId}/`;
      const card = `[data-library-id="${workId}"]`;
      const model = `/_data/library/${workId}/model.3dss.json`;
      // A shorter viewport gives the public list room to scroll on desktop.
      await page.cmd('Emulation.setDeviceMetricsOverride', { width, height: 480, deviceScaleFactor: 1, mobile: width === 360 });
      for (const detail of [false, true]) {
        await go(page, '/library/');
        await page.evaluate(`(() => {const q=document.getElementById('search'), s=document.getElementById('sort');
          q.value='26'; q.dispatchEvent(new Event('input')); s.value='title'; s.dispatchEvent(new Event('change'));})()`);
        let listScroll;
        const route = detail ? workPath : '/library/';
        if (detail) {
          listScroll = await click(page, card + ' .work-detail');
          await waitFor(() => page.evaluate('location.pathname===' + JSON.stringify(route) + ' && document.readyState==="complete"'), 'Library to work details');
          await click(page, '#work-information > summary');
        }
        const selector = detail ? '#work-information a[data-atlas-expand]' : card + ' .reading-viewer';
        const y = await click(page, selector);
        if (!detail) listScroll = y;
        await inspectAndReturn(page, model, route, { scroll: listScroll });
        if (detail) await click(page, 'main a[href^="/library/?"]');

        const listRestored = () => page.evaluate(`location.pathname==='/library/' && document.readyState==='complete' &&
          document.getElementById('search')?.value==='26' && document.getElementById('sort')?.value==='title' &&
          Math.abs(scrollY-${listScroll}) <= 1`);
        await waitFor(listRestored, 'explicit return restores list filters and position');
        assert(listScroll > 0, 'fixture scrolls before leaving the list');
        listScroll = await click(page, card + ' ' + (detail ? '.work-detail' : '.reading-viewer'));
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
  console.log('[check:reading-journey] PASS ' + JSON.stringify({ journeys: results, fullscreenRestoreFocus, hashchangeFocus, unsafeReturnCases: 6, scope: 'Chromium viewport checks, including explicit return and browser Back to the filtered list' }));
} finally { await server.close(); }

// Follow the work page and full Viewer through a whole-to-detail round trip.
await import('./atlas-zoom.mjs');
await import('./atlas-handoff.mjs');
await import('./meta-atlas-download-browser.mjs');
