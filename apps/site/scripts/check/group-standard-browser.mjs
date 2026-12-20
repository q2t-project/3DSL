import assert from 'node:assert/strict';
import {serveBuild,waitFor,withBrowser} from './site-browser.mjs';
const server=await serveBuild();
const example='/preview-reconstruction/models/group-example.3dss.json';
try{
 for(const width of [1280,390])await withBrowser(async page=>{
  page.events.addEventListener('Page.javascriptDialogOpening',({detail})=>{page.cmd('Page.handleJavaScriptDialog',{accept:detail.type==='beforeunload'}).catch(()=>{});});
  await page.cmd('Emulation.setDeviceMetricsOverride',{width,height:844,deviceScaleFactor:1,mobile:width===390});
  const nav=async (host,id,ready)=>{
   const target=server.origin+'/app/'+host+'/?model='+encodeURIComponent(example);
   await page.cmd('Page.navigate',{url:target});
   await waitFor(async()=>{try{return await page.evaluate(`location.href===${JSON.stringify(target)}&&!!document.getElementById('${id}')?.contentDocument?.querySelector('${ready}')`)}catch{return false}},host+' group controls',45000);
  };
  const run=(id,code)=>page.evaluate(`(()=>{const f=document.getElementById('${id}'),d=f.contentDocument,w=f.contentWindow,$=s=>d.querySelector(s);${code}})()`);
  const modeler='app-modeler-iframe',viewer='app-viewer-iframe';
  await nav('modeler',modeler,'#g2');console.log('standard modeler loaded',width);
  await waitFor(()=>run(modeler,'return !$("#g2").hidden&&$("#g2id").options.length===1;'),'loaded group');
  assert(await run(modeler,'return !$("#gb").hidden;'));
  await run(modeler,'$("#gb").open=true;$("#gb-end").value="end_b";$("#gb-end").dispatchEvent(new Event("change"));$("#gb-basis").value="群全体の受賞を確認";$("#gb-basis").dispatchEvent(new Event("input"));$("#gb-preview").click();');
  assert(await run(modeler,'return !$("#gb-save").disabled;'));
  await run(modeler,'$("#gb-save").click();');
  assert(await run(modeler,'return $("#gb-msg").textContent.includes("確定");'));
  await run(modeler,'$("#gb").open=false;$("[data-action=undo]").click();');
  assert(await run(modeler,'return $("#gb-basis").value.includes("授賞記録");'));
  await run(modeler,'$("#g2select").click();$("#ga").open=true;$("#ga-label").value="試験群";$("#ga-add").click();$("#ga-preview").click();');
  assert(await run(modeler,'return !$("#ga-save").disabled;'));
  await run(modeler,'$("#ga-save").click();$("#ga").open=false;');
  assert.equal(await run(modeler,'return $("#g2id").options.length;'),2);
  // Confirm the actual standard entry offers native authoring, not only an imported sample.
  await run(modeler,'w.confirm=()=>true;$("[data-action=new-scene]").click();');
  await waitFor(()=>run(modeler,'return !$("#ga").hidden&&$("#g2").hidden;'),'new native scene');
  assert(await run(modeler,'return $("#ga-upgrade-row").hidden;'));
  await nav('viewer',viewer,'#reading-search');console.log('standard viewer loaded',width);
  await waitFor(()=>run(viewer,'return !!w.viewerDiagnostics?.snapshot()?.camera;'),'viewer ready');
  await run(viewer,'$("#reading-search").value="合唱団";$("#reading-search-button").click();');
  await waitFor(()=>run(viewer,'return [...d.querySelectorAll(".result-button")].some(x=>x.textContent.includes("合唱団"));'),'group search');
  await run(viewer,'[...d.querySelectorAll(".result-button")].find(x=>x.textContent.includes("合唱団")).click();$("#reading-scope").value="related";$("#reading-scope").dispatchEvent(new Event("change"));');
  await waitFor(()=>run(viewer,'return !!$("#g2fold")&&w.viewerDiagnostics.snapshot().bridgeState.scope.length===5;'),'expanded group');
  const before=await run(viewer,'return w.viewerDiagnostics.snapshot().bridgeState;');
  await run(viewer,'$("#g2fold").click();');
  await waitFor(()=>run(viewer,'return w.viewerDiagnostics.snapshot().bridgeState.scope.length===3;'),'folded group');
  const folded=await run(viewer,'return w.viewerDiagnostics.snapshot().bridgeState;');
  assert.deepEqual(folded.camera,before.camera);
  await run(viewer,'$("#g2fold").click();');
  await waitFor(()=>run(viewer,'return w.viewerDiagnostics.snapshot().bridgeState.scope.length===5;'),'restored group');
  assert.deepEqual((await run(viewer,'return w.viewerDiagnostics.snapshot().bridgeState;')).camera,before.camera);
  console.log(`standard Viewer/Modeler ${width}: group edit, native new, fold 5→3→5 camera preserved PASS`);
 });
}finally{await server.close();}
