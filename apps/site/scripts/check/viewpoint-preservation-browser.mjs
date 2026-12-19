// A frame change changes visibility, not the camera. Exercise the shipped readers.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { serveBuild, waitFor, withBrowser } from './site-browser.mjs';
const models = ['26111901','26112101','26112201','26120301','26120302','26120901','26121101']
  .map(id => [id, '/_data/library/'+id+'/model.3dss.json']);
const home=await readFile(new URL('../../dist/meta-atlas/index.html',import.meta.url),'utf8');
const homeSrc=home.match(/<iframe[^>]+src="([^"]*contract_viewer[^"]+)"/)?.[1];
assert(homeSrc,'home reader iframe');
const homeModel=new URL(homeSrc.replaceAll('&amp;','&'),'https://example.invalid').searchParams.get('model');
assert(homeModel?.startsWith('/meta-atlas/'),'home model path');
models.push(['home',homeModel]);
const server = await serveBuild();
const results = [];
try {
  for (const width of [390,1280]) {
    await withBrowser(async page => {
      await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390});
      for (const [name,path] of models) {
        const url=server.origin+'/preview-reconstruction/contract_viewer/reader.html?model='+encodeURIComponent(path)+'&controls=atlas';
        const nav=await page.cmd('Page.navigate',{url});
        assert(!nav.errorText,name+' navigation failed');
        await waitFor(async()=>{
          try{return await page.evaluate('location.href==='+JSON.stringify(url)+'&&!!window.viewerDiagnostics&&!!viewerDiagnostics.snapshot().camera&&!!viewerDiagnostics.snapshot().controls?.frameRange')}
          catch(error){if(/context|navigat/i.test(error.message))return false;throw error;}
        },name+' actual reader loaded',45000);
        await page.evaluate('window.viewerBootReady.then(()=>true)');
        const read = () => page.evaluate('(()=>{const s=viewerDiagnostics.snapshot(),r=document.getElementById("viewer-canvas").getBoundingClientRect();return {camera:s.camera,frame:s.frame,range:s.controls.frameRange,viewport:[r.left,r.top,r.width,r.height]}})()');
        const initial=await read();
        assert(initial.viewport[2]>0&&initial.viewport[3]>0,name+' canvas exists');
        const {min,max}=initial.range;
        const frames=[...new Set([min,Math.min(min+1,max),Math.floor((min+max)/2),max,min])];
        let count=0;
        for(const adjusted of [false,true]){
          if(adjusted) await page.evaluate('viewerDiagnostics.cameraZoom(-.15).then(()=>viewerDiagnostics.cameraOrbit(.12,-.08))');
          const fixed=await read();
          for(const n of frames){
            await page.evaluate('viewerDiagnostics.setFrame('+n+')');
            const current=await read();
            assert.equal(current.frame,n,name+' selected requested frame');
            assert.deepEqual(current.camera,fixed.camera,name+' frame '+n+' moved camera');
            assert.deepEqual(current.viewport,fixed.viewport,name+' frame '+n+' moved viewport');
            count++;
          }
          for(const method of ['frameFirst','frameLast']){
            await page.evaluate('viewerDiagnostics.'+method+'()');
            const current=await read();
            assert.deepEqual(current.camera,fixed.camera,name+' '+method+' moved camera');
            assert.deepEqual(current.viewport,fixed.viewport,name+' '+method+' moved viewport');
            count++;
          }
        }
        results.push({name,width,checks:count});
      }
      // Finance reader's ordinary route select must not implicitly fit.
      const url=server.origin+'/library/26120901/read/';
      await page.cmd('Page.navigate',{url});
      await waitFor(async()=>{try{return await page.evaluate('location.href==='+JSON.stringify(url)+'&&typeof view!=="undefined"&&!!view.snapshot().width')}catch(e){if(/context|navigat/i.test(e.message))return false;throw e;}},'finance reader ready');
      const readFinance=()=>page.evaluate('(()=>{const c=view.snapshot(),r=document.getElementById("plot").getBoundingClientRect();return {camera:[c.state.theta,c.state.elev,c.state.center,c.state.zoom,c.state.pan,c.baseScale,c.fitOffset],viewport:[r.left+scrollX,r.top+scrollY,r.width,r.height]}})()');
      for(const adjusted of [false,true]){
        if(adjusted)await page.evaluate('view.zoom(1.25);view.orbit(8,4);true');
        const before=await readFinance();
        for(const route of ['sale','k-overview','','sale']){
          await page.evaluate('(()=>{const select=document.getElementById("route");select.value='+JSON.stringify(route)+';select.dispatchEvent(new Event("change",{bubbles:true}));return true;})()');
          assert.deepEqual(await readFinance(),before,'finance route moves projection at '+width);
        }
      }
      results.push({name:'finance reader',width,checks:8});
    });
  }
  console.log('[viewpoint-preservation-browser] PASS '+JSON.stringify(results));
} finally {await server.close();}
