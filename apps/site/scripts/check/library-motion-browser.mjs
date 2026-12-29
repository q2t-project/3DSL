import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {serveBuild, withBrowser, waitFor} from './site-browser.mjs';
import {setTimeout as delay} from 'node:timers/promises';

// Serve a reordered copy of the embedded model. Leave the source and build untouched.
const entryPath='/library/26122004/';
function reorderedEntry() {
  const html=readFileSync(new URL('../../dist'+entryPath+'index.html',import.meta.url),'utf8');
  const source=html.match(/<script\b[^>]*\bid="entry-source"[^>]*>([^<]*)<\/script>/)?.[1];
  assert(source,'embedded information atlas');
  const doc=JSON.parse(source);
  const trace=doc.points.findIndex(p=>p.meta.uuid==='ecf57751-24af-5a3d-8c07-0d7c3681b673');
  const loss=doc.points.findIndex(p=>p.meta.uuid==='19be1be7-e16f-5e0b-969e-8d1499db2236');
  assert(trace>=0&&loss>=0);
  [doc.points[trace],doc.points[loss]]=[doc.points[loss],doc.points[trace]];
  // Move only the three foreground lines. Keep the background paint order unchanged.
  const primary=new Set([
    '478eaee8-4ade-5417-a201-4d1ed54085ff',
    '38b0098b-452e-5728-95df-abf479236edc',
    '1daf59e8-7ead-5ea8-8e40-27eb1a842b4a'
  ]);
  const foreground=doc.lines.filter(l=>primary.has(l.meta.uuid));
  assert.equal(foreground.length,3);
  doc.lines=[...doc.lines.filter(l=>!primary.has(l.meta.uuid)),...foreground.reverse()];
  return Buffer.from(html.replace(source,()=>JSON.stringify(doc).replace(/</g,'\\u003c')));
}

async function checkEntry({cmd,evaluate},url) {
  await cmd('Page.navigate',{url});
  await waitFor(()=>evaluate('location.href==='+JSON.stringify(url)+' && !!document.querySelector("[data-information-entry].ready")'),'interactive entry');
  const result=await evaluate(`(async()=>{
    await document.fonts.ready;
    const root=document.querySelector('[data-information-entry]');
    const canvas=root.querySelector('canvas'),scope=root.querySelector('#entry-scope'),note=root.querySelector('#entry-explain');
    const picture=()=>canvas.toDataURL();
    const initial=picture(),terms=[],frames=[];
    for (const b of root.querySelectorAll('.term')) {
      b.click();
      terms.push([b.textContent,scope.textContent,note.hidden?'':note.textContent.slice(0,5),b.getAttribute('aria-pressed')]);
      frames.push(picture());
      b.click();
      if(!note.hidden||b.getAttribute('aria-pressed')!=='false'||picture()!==initial)throw Error('deselect '+b.textContent);
    }
    root.querySelector('#entry-zoom').click();
    await new Promise(requestAnimationFrame);
    return {terms,frames:[initial,...frames,picture()],scope:scope.textContent};
  })()`);
  assert.deepEqual(result.terms,[
    ['差異','差異','差異とは、','true'],['痕跡','痕跡','痕跡とは、','true'],
    ['一次記録','一次記録','一次記録は','true'],['消失','消失','消えたのは','true']
  ]);
  assert.equal(result.scope,'全景');
  assert.equal(new Set(result.frames).size,6,'initial, four selections and overview differ');
  assert(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'no horizontal page overflow');
  return result.frames;
}

const available = [process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).some(bin=>spawnSync(bin,['--version']).status===0);
if (!available) {
  console.log('[check:library-motion-browser] SKIP: Chromium unavailable');
} else {
  const fixtures=new Map([[entryPath+'reordered.html',reorderedEntry()]]);
  const server=await serveBuild(fixtures);
  try {
    await withBrowser(async ({cmd,evaluate})=>{
      await cmd('Network.enable');
      await cmd('Network.setBlockedURLs',{urlPatterns:[{urlPattern:server.origin+'/*',block:false},{urlPattern:'http://*:*/*',block:true},{urlPattern:'https://*:*/*',block:true}]});
      for (const width of [390,1280]) {
        await cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
        await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
        await cmd('Page.navigate',{url:server.origin+'/library/'});
        await waitFor(()=>evaluate('!!document.querySelector("#library-motion-toggle:not([hidden])")'),'motion toggle');
        const ids=await evaluate('[...document.querySelectorAll("[data-library-id]")].map(e=>e.dataset.libraryId)');
        assert(ids.length>0);
        const supports=await evaluate('!!document.createElement("video").canPlayType(\'video/mp4; codecs="avc1.42E01E"\')');
        if(supports) {
          for (const id of ids) {
            const selector=JSON.stringify('[data-library-id="'+id+'"] [data-motion]');
            await evaluate('document.querySelector('+selector+').scrollIntoView({block:"center",behavior:"instant"})');
            await waitFor(()=>evaluate('!!document.querySelector('+selector+'+" video[data-playing]") && document.querySelectorAll("[data-motion] video").length===1'),id+': center-only motion',15000);
          }
          await evaluate('document.querySelector("#library-motion-toggle").click()');
          await waitFor(()=>evaluate('!document.querySelector("[data-motion] video")'),'manual pause');
          await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
          await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
          await delay(300);
          assert(await evaluate('!document.querySelector("[data-motion] video")'),'manual pause survives media preference changes');
        }
        await cmd('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
        await cmd('Page.navigate',{url:server.origin+'/library/'});
        await waitFor(()=>evaluate('!!document.querySelector("#library-motion-toggle:not([hidden])")'),'reduced motion toggle');
        await delay(300);
        assert(await evaluate('!document.querySelector("[data-motion] video")'),'reduced motion initial state');
        const entry=server.origin+entryPath;
        const original=await checkEntry({cmd,evaluate},entry);
        const reordered=await checkEntry({cmd,evaluate},entry+'reordered.html');
        assert(original.every((frame,i)=>frame===reordered[i]),'same entry rendering after point and line reordering');
        console.log('[check:library-motion-browser] PASS',width,ids.length,'works',supports?'with playable MP4':'static fallback (codec unavailable)');
      }
    });
  } finally {await server.close();}
}
