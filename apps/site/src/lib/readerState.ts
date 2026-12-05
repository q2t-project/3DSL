import { createHash } from "node:crypto";

// A reading bookmark belongs to this reader implementation, not to the 3DSS
// document format or the Viewer's save/export contract.
export const readingStateWorkIds = ["26111901", "26112101", "26112201", "26120301", "26120302"] as const;
export function supportsReadingState(id: string): boolean {
  return (readingStateWorkIds as readonly string[]).includes(id);
}

export function withReaderState(html: string, id: string, source: string, compatibleRevisions: readonly string[] = []): string {
  if (!supportsReadingState(id)) throw new Error("Reading state is not supported: " + id);
  const revision = createHash("sha256").update("reading-state-1\0" + id + "\0" + source).digest("hex");
  const end = html.lastIndexOf("</body>") >= 0 ? html.lastIndexOf("</body>") : html.lastIndexOf("</html>");
  if (end < 0) throw new Error("Hosted reader has no document end");
  const script = `<script>
(()=>{
  if(parent===window || !/^https?:$/.test(location.protocol))return;
  const channel="3dsl-reading-state",workId=${JSON.stringify(id)},revision=${JSON.stringify(revision)};
  const compatibleRevisions=${JSON.stringify(compatibleRevisions)};
  const parentOrigin=location.origin,limit=524288,ports=new Set();
  let restoring=false,waitingHello=null,lastHello="";
  const envelope=request=>({channel,protocol:1,workId,requestId:request.requestId,action:request.action,revision});
  const validRequest=request=>request && request.channel===channel && request.protocol===1 && request.workId===workId
    && typeof request.requestId==="string" && /^[a-zA-Z0-9_-]{1,80}$/.test(request.requestId);
  function openPort(request){
    // The fragment is supplied only in the trusted reader's initial URL. It is
    // never sent to a replacement iframe document in a window message.
    const token=new URLSearchParams(location.hash.slice(1)).get("reading-session");
    if(!/^[a-f0-9]{64}$/.test(token || ""))return;
    const handshake=request.requestId+":"+token;if(handshake===lastHello)return;
    const adapter=window.__3dslReadingState;
    if(!adapter || typeof adapter.capture!=="function" || typeof adapter.restore!=="function"){
      parent.postMessage({...envelope(request),token,ok:false,error:"図の準備ができていません。読み込み後にもう一度お試しください。"},parentOrigin);
      return;
    }
    lastHello=handshake;
    const connection=new MessageChannel(),port=connection.port1;ports.add(port);
    port.onmessage=async event=>{
      const message=event.data;
      if(!validRequest(message) || !["capture","restore"].includes(message.action))return;
      const reply=data=>port.postMessage({...envelope(message),...data});
      let ownsRestore=false;
      try{
        if(restoring)throw new Error("読解状態を戻しています。完了後にもう一度お試しください。");
        if(message.action==="capture"){
          const state=await adapter.capture();
          const serialized=JSON.stringify(state);
          if(!state || Array.isArray(state) || typeof state!=="object" || !serialized || serialized.length>limit)throw new Error("この読解状態は保存できません。");
          reply({ok:true,state:JSON.parse(serialized)});return;
        }
        if(message.revision!==revision && !compatibleRevisions.includes(message.revision))throw new Error("図が更新されたため、この保存状態は使えません。新しい図で読み始めて、保存し直してください。");
        const serialized=JSON.stringify(message.state);
        if(!message.state || Array.isArray(message.state) || typeof message.state!=="object" || !serialized || serialized.length>limit)throw new Error("保存した読解状態を読み込めません。");
        restoring=true;ownsRestore=true;
        if(await adapter.restore(JSON.parse(serialized))!==true)throw new Error("保存した読解状態を読み込めません。");
        const legend=document.getElementById("atlas-common-legend-dialog");
        if(legend?.open){
          // Native modal close refocuses its previous element. Keep the child
          // background inert during that synchronous step so the parent keeps focus.
          const body=document.body,wasInert=body.inert;body.inert=true;
          try{legend.close("reading-state-restore");}finally{body.inert=wasInert;}
        }
        reply({ok:true});
      }catch(error){reply({ok:false,error:error instanceof Error?error.message:"読解状態を扱えませんでした。"});}
      finally{if(ownsRestore)restoring=false;}
    };
    port.start();
    parent.postMessage({...envelope(request),token,ok:true,compatibleRevisions},parentOrigin,[connection.port2]);
  }
  window.addEventListener("message",event=>{
    const request=event.data;
    if(event.source!==parent || event.origin!==parentOrigin || !validRequest(request) || request.action!=="hello")return;
    waitingHello=request;openPort(request);
  });
  // Setting a fragment on an already-loaded iframe can be a same-document
  // navigation. Retry only the harmless handshake when that fragment arrives.
  window.addEventListener("hashchange",()=>{if(waitingHello)openPort(waitingHello);});
  window.addEventListener("pagehide",()=>{waitingHello=null;for(const port of ports)port.close();ports.clear();});
})();
</script>`;
  return html.slice(0, end) + script + html.slice(end);
}
