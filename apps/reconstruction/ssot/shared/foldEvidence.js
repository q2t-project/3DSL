import {topology,localScope,project} from './fold.js'
const digest=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v))))].map(n=>n.toString(16).padStart(2,'0')).join('')
// Only the application-supplied catalogue is a source of reviewed evidence.
// The opened 3DSS file never supplies its own suppression authority.
export function createFoldEvidence(catalogUrl,{structural=false}={}){
 const plans=new WeakMap(),structures=new WeakMap()
 let catalog
 async function fetchJSON(url){const r=await fetch(url);if(!r.ok)throw Error('missing evidence');return r.json()}
 async function prepare(model){
  plans.delete(model);structures.delete(model)
  if(!model.scene.groups?.length)return
  if(structural)try{structures.set(model,topology(model.scene))}catch{}
  try{
   catalog??=fetchJSON(catalogUrl)
   const sceneDigest=await digest(model.scene)
   const entry=(await catalog).find(e=>e.sceneDigest===sceneDigest)
   if(!entry)return
   const url=new URL(entry.path,catalogUrl)
   if(url.origin!==catalogUrl.origin)throw Error('catalog origin')
   const evidence=await fetchJSON(url)
   if(await digest(evidence)!==entry.digest||evidence.sceneDigest!==sceneDigest||evidence.version!==1)throw Error('evidence mismatch')
   const top=topology(model.scene,evidence.bindings),cert=new Map()
   for(const g of evidence.groups){
    const p=top.parts.get(g.id)
    if(!p||cert.has(g.id)||g.question!=='structure'||g.answer?.id!==g.id||!g.omit.every(i=>p.nodes.includes(i)||p.inside.includes(i)))throw Error('bad evidence')
    cert.set(g.id,{question:g.question,omit:new Set(g.omit),answer:g.answer})
   }
   plans.set(model,{top,cert,frame:evidence.frame})
  }catch{plans.delete(model)}
 }
 function projection(model,id,frame){
  const p=plans.get(model)
  if(p?.cert.has(id)&&p.frame===frame){
   const result=project(p.top,{closed:[id],certificate:p.cert,scope:localScope(p.top,id),frame})
   if(!result.unavailable.has(id)&&result.summaries.has(id))return {projection:result,answer:result.summaries.get(id)}
  }
  // For an arbitrary validated model only answer the explicit structural question.
  // No semantic summary, quantity aggregation, identity inference or implicit
  // permission from a self-supplied certificate. Every original member/edge is
  // available verbatim in the folded panel; boundaries and ports stay in situ.
  const t=structures.get(model),part=t?.parts.get(id);if(!part)return null;
  const scope=localScope(t,id),g=t.groups.get(id);
  const retained=g.representative_ref||[...part.boundary][0]||part.nodes[0];
  if(!retained)return null;
  const omit=new Set([...part.nodes,...part.inside].filter(e=>e!==retained));
  const records=[...scope].map(uuid=>({uuid,record:t.objects.get(uuid)}));
  const groupRecords=[...t.groups.values()].filter(x=>x.id===id||[...t.closure.get(x.id)].some(e=>t.closure.get(id).has(e)));
  const relatedRecords={quantities:(t.s.quantities||[]).filter(x=>scope.has(x.element_ref)),comparisons:(t.s.comparisons||[]).filter(x=>x.subject_group_ref===id||x.cases?.some(c=>c.element_refs?.some(e=>scope.has(e)))),axis_rules:(t.s.axis_rules||[]).filter(x=>x.point_refs?.some(e=>scope.has(e))),coordinate_contexts:(t.s.coordinate_contexts||[]).filter(x=>x.element_refs?.some(e=>scope.has(e)))};
  const answer={id,label:g.label,mode:'structure-only',statement:'構成と外部接続だけを確認する折り畳み。数量・照合条件・意味の要約ではありません。全記録は原本のまま確認でき、展開で元の配置に戻ります。',records,groupRecords,relatedRecords,memberIds:[...t.closure.get(id)],boundaryLines:part.outside};
  const certificate=new Map([[id,{question:'structure',omit,answer}]]);
  const result=project(t,{closed:[id],certificate,scope,frame});
  if(result.unavailable.has(id)||!result.summaries.has(id)||!result.omitted.size)return null;
  return {projection:result,answer};
 }
 return {prepare,projection}
}
