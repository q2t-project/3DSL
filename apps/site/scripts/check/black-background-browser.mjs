// Test the generated site in real Chromium; capture actual rendered pixels.
// Check the six current dedicated readers; retain work-page screenshots as context evidence.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {serveBuild,withBrowser,waitFor} from './site-browser.mjs';

const output='ci-logs/black-background';
await mkdir(output,{recursive:true});
const frames={'26111901':1,'26112101':0,'26112201':135,'26120301':0,'26120302':1,'26120901':0,'26121101':0,'26122001':0,'26122002':0,'26122003':0,'26122004':0,'26122005':1,'26123001':0,'26123002':0};
const ids=Object.keys(frames);
const report={scope:'generated site; actual Chromium; desktop and emulated mobile, not Android hardware',cards:[],viewer:[],readers:[],failures:[]};
const server=await serveBuild();
function check(ok,label) {if(!ok)report.failures.push(label);}
try {
  await withBrowser(async({cmd,evaluate,events})=>{
    const exceptions=[];
    events.addEventListener('Runtime.exceptionThrown',e=>exceptions.push(e.detail.exceptionDetails.text));
    await cmd('Runtime.enable');
    await cmd('Network.enable');
    await cmd('Network.setBlockedURLs',{urlPatterns:[{urlPattern:server.origin+'/*',block:false},{urlPattern:'http://*:*/*',block:true},{urlPattern:'https://*:*/*',block:true}]});
    async function go(route){
      const nav=await cmd('Page.navigate',{url:server.origin+route});
      assert(!nav.errorText,route+': '+nav.errorText);
      await waitFor(async()=>{
        try{return await evaluate('location.pathname==='+JSON.stringify(new URL(route,server.origin).pathname)+' && document.readyState==="complete"');}
        catch(e){if(/context|navigat/i.test(e.message))return false;throw e;}
      },route,45000);
    }
    async function png(name,clip){
      const shot=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,fromSurface:true,...(clip?{clip:{...clip,scale:1}}:{})});
      const buffer=Buffer.from(shot.data,'base64');
      await writeFile(join(output,name+'.png'),buffer);
      return buffer;
    }
    async function pixels(buffer,box){
      const m=await sharp(buffer).metadata();
      let img=sharp(buffer);
      if(box) {
        const left=Math.max(0,Math.ceil(box.x+3)),top=Math.max(0,Math.ceil(box.y+3));
        const width=Math.max(1,Math.min(m.width-left,Math.floor(box.width-6))),height=Math.max(1,Math.min(m.height-top,Math.floor(box.height-6)));
        img=img.extract({left,top,width,height});
      }
      const {data,info}=await img.removeAlpha().raw().toBuffer({resolveWithObject:true});
      let black=0,nearBlack=0,ink=0;
      const n=info.width*info.height;
      for(let i=0;i<data.length;i+=info.channels){
        if(data[i]===0&&data[i+1]===0&&data[i+2]===0)black++;
        if(Math.max(data[i],data[i+1],data[i+2])<=12)nearBlack++;
        if(Math.max(data[i],data[i+1],data[i+2])>=92)ink++;
      }
      return {width:info.width,height:info.height,black:Number((black/n).toFixed(4)),nearBlack:Number((nearBlack/n).toFixed(4)),ink:Number((ink/n).toFixed(4))};
    }
    const settle=()=>evaluate('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))');
    for(const width of [390,1280]){
      const height=width===390?844:860;
      await cmd('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width===390});
      await cmd('Emulation.setTouchEmulationEnabled',{enabled:width===390});
      await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await go('/library/');
      await settle();
      const cards=await evaluate(`[...document.querySelectorAll('[data-library-id]')].map(card=>{
        const svg=card.querySelector('img[data-preview-frame]'),r=svg?.getBoundingClientRect();
        return {id:card.dataset.libraryId,frame:svg?.dataset.previewFrame,route:svg?.dataset.previewRoute??null,
          imageReady:svg?.complete&&svg.naturalWidth>0,bg:svg&&getComputedStyle(svg.parentElement).backgroundColor,
          circles:svg?.querySelectorAll('circle').length,lines:svg?.querySelectorAll('line,polyline').length,
          box:r?{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height}:null,
          detail:card.querySelector('a.work-detail')?.getAttribute('href'),
          viewer:card.querySelector('a.reading-viewer')?.getAttribute('href')};
      })`);
      check(JSON.stringify(cards.map(x=>x.id).sort())===JSON.stringify([...ids].sort()),'expected published work IDs '+width);
      for(const c of cards){
        if(!c.box){check(false,'missing full-scene preview '+c.id+' '+width);continue;}
        // Capture within the viewport. A full-page screenshot of the tall
        // single-column list can exceed the mobile compositor tile limit.
        // The stills use lossy WebP: test near-black image pixels plus exact
        // pure black container and nonzero visible ink, not exact RGB alone.
        const selector=JSON.stringify('[data-library-id="'+c.id+'"] img[data-preview-frame]');
        await evaluate('document.querySelector('+selector+').scrollIntoView({block:"center",behavior:"instant"})');
        await settle();
        const box=await evaluate('(()=>{const r=document.querySelector('+selector+').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()');
        const capture=await cmd('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true});
        const shot=Buffer.from(capture.data,'base64');
        await writeFile(join(output,'library-'+c.id+'-'+width+'.png'),shot);
        const px=await pixels(shot,box);
        const row={width,...c,pixels:px};report.cards.push(row);
        check(c.bg==='rgb(0, 0, 0)'&&c.imageReady&&px.nearBlack>.80&&px.ink>.001,'card visibility/background '+c.id+' '+width);
        check(c.id==='26120302'?c.frame==='1':true,'representative range '+c.id+' '+width);
      }
      await cmd('Emulation.setEmulatedMedia',{features:[]});
      for(const id of ids){
        await go('/app/viewer/?model='+encodeURIComponent('/_data/library/'+id+'/model.3dss.json'));
        const expr=`(()=>{const f=document.getElementById('app-viewer-iframe'),w=f?.contentWindow,d=f?.contentDocument,c=d?.getElementById('viewer-canvas');
         if(!w?.viewerDiagnostics?.snapshot().renderAvailable||w.viewerDiagnostics.snapshot().loading||!c?.clientWidth||!c?.clientHeight)return null;
         const a=f.getBoundingClientRect(),b=c.getBoundingClientRect();
         return {background:w.getComputedStyle(c).backgroundColor,frame:w.viewerDiagnostics.snapshot().frame,
          box:{x:a.x+b.x+scrollX,y:a.y+b.y+scrollY,width:b.width,height:b.height}};})()`;
        try{
          await waitFor(()=>evaluate(expr),'Viewer '+id,60000);
          if (id === '26122005') {
            const view = await evaluate('document.getElementById("app-viewer-iframe").contentWindow.viewerDiagnostics.snapshot()');
            check(view.frame === 1 && view.entryCount === 619 && view.camera?.distance === 910, 'industry opening view '+width);
          }
          await evaluate('document.getElementById("app-viewer-iframe").contentWindow.viewerDiagnostics.setFrame('+frames[id]+')');
          await settle();
          const state=await evaluate(expr);
          const shot=await png('viewer-'+id+'-'+width);
          const px=await pixels(shot,state.box);
          report.viewer.push({id,width,...state,pixels:px});
          check(state.background==='rgb(0, 0, 0)'&&px.black>.45&&px.ink>.001,'Viewer pixel background/ink '+id+' '+width);
        }catch(error){check(false,'Viewer '+id+' '+width+': '+error.message);}
      }
      // Collect evidence of existing reader palettes, not a declaration that they were migrated.
      for(const card of cards){
        try{
          await go(new URL(card.detail,server.origin).pathname);
          const stage=await evaluate(`(()=>{const f=document.querySelector('[data-guided-stage] iframe:not([hidden])');
            if(!f)return null;f.scrollIntoView({block:'center'});return {src:f.getAttribute('src'),title:f.title};})()`);
          await settle();
          await new Promise(r=>setTimeout(r,500));
          await png('reader-'+card.id+'-'+width);
          report.readers.push({id:card.id,width,stage,scope:'actual public work page; independent reader palette not asserted'});
        }catch(error){report.readers.push({id:card.id,width,error:error.message});}
      }
      // Phase 2: live, dedicated readers, at the exact generated route.
      const themeCases={
        '26111901':['#scene canvas','#list',3,'#home'],
        '26112101':['#plot','#startSeparation',null,'#reset'],
        '26112201':['#unified-scene svg','#unified-first-reading',null,'#unified-mode'],
        '26120301':['#map','#all',null,'#overview'],
        '26120302':['#plot','#selection',2,'#home'],
        '26120901':['#plot','#all',null,'#k-backbone'],
      };
      for(const [id,[selector,action,index,reset]] of Object.entries(themeCases)){
        try{
          await go('/library/'+id+'/read/');
          const expression=`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e?.getClientRects().length)return null;const r=e.getBoundingClientRect();if(!r.width||!r.height)return null;return {bg:getComputedStyle(e).backgroundColor,body:getComputedStyle(document.body).backgroundColor,theme:!!document.querySelector('[data-reader-theme]'),overflow:document.documentElement.scrollWidth>innerWidth+1,box:{x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height}}})()`;
          await waitFor(()=>evaluate(expression),'dedicated reader '+id,45000);
          async function capture(state){
            await settle();
            const result=await evaluate(expression);
            assert(result,'scene exists '+id+' '+state);
            const shot=await png('dedicated-'+id+'-'+width+'-'+state,result.box);
            const px=await pixels(shot);
            report.readers.push({id,width,state,...result,pixels:px,scope:'dedicated live reader'});
            check(result.theme&&result.bg==='rgb(0, 0, 0)'&&result.body==='rgb(11, 15, 20)'&&!result.overflow&&px.black>.01&&px.ink>.001,'dedicated reader background/ink '+id+' '+width+' '+state);
          }
          await capture('initial');
          if(id!=='26120901'){
            await evaluate('document.querySelector("#atlas-common-legend").click()');
            const legend=await evaluate(`(()=>{const d=document.querySelector('#atlas-common-legend-dialog');return {open:d.open,black:[...d.querySelectorAll('.atlas-legend-samples svg')].every(e=>getComputedStyle(e).backgroundColor==='rgb(0, 0, 0)')}})()`);
            check(legend.open&&legend.black,'dark legend '+id+' '+width);
            await evaluate('document.querySelector("#atlas-common-legend-close").click()');
          }
          await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(action)});if(${JSON.stringify(index)}===null)e.click();else{e.selectedIndex=${JSON.stringify(index)};e.dispatchEvent(new Event('change',{bubbles:true}));}})()`);
          await capture('selected');
          await evaluate('document.querySelector('+JSON.stringify(reset)+').click()');
          await capture('reset');
        }catch(error){check(false,'dedicated reader '+id+' '+width+': '+error.message);}
      }
      await go('/');
      await settle();
      await png('home-'+width);
      report.readers.push({id:'whole-structure',width,scope:'actual homepage; independent reader palette not asserted'});
    }
    report.exceptions=exceptions;
  });
} finally {
  await server.close();
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log('[black-background-browser]',JSON.stringify(report));
}
assert.deepEqual(report.failures,[],'black background/visible ink browser checks');
console.log('[black-background-browser] PASS actual Chromium screenshots; six live dedicated readers');
