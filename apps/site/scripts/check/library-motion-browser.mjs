import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {serveBuild, withBrowser, waitFor} from './site-browser.mjs';
import {setTimeout as delay} from 'node:timers/promises';

const available = [process.env.CHROME_BIN,'google-chrome','chromium','chromium-browser'].filter(Boolean).some(bin=>spawnSync(bin,['--version']).status===0);
if (!available) {
  console.log('[check:library-motion-browser] SKIP: Chromium unavailable');
} else {
  const server=await serveBuild();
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
        await cmd('Page.navigate',{url:server.origin+'/library/26122004/'});
        await waitFor(()=>evaluate('!!document.querySelector("[data-information-entry].ready")'),'interactive entry');
        await evaluate('document.querySelector("[data-information-entry] .term[data-i=\\\"1\\\"]").click()');
        assert(await evaluate('document.querySelector("[data-information-entry] .term[data-i=\\\"1\\\"]").getAttribute("aria-pressed")==="true" && !document.querySelector("#entry-explain").hidden'),'term highlights its relation');
        await evaluate('document.querySelector("#entry-zoom").click()');
        await waitFor(()=>evaluate('document.querySelector("#entry-scope").textContent==="全景"'),'overview toggle');
        assert(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),'no horizontal page overflow');
        console.log('[check:library-motion-browser] PASS',width,ids.length,'works',supports?'with playable MP4':'static fallback (codec unavailable)');
      }
    });
  } finally {await server.close();}
}
