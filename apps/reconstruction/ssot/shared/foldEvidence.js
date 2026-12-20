import {topology,localScope,project} from './fold.js'
const digest=async v=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(v))))].map(n=>n.toString(16).padStart(2,'0')).join('')
// Only the application-supplied catalogue is a source of reviewed evidence.
// The opened 3DSS file never supplies its own suppression authority.
export function createFoldEvidence(catalogUrl){
 const plans=new WeakMap()
 let catalog
 async function fetchJSON(url){const r=await fetch(url);if(!r.ok)throw Error('missing evidence');return r.json()}
 async function prepare(model){
  plans.delete(model)
  if(!model.scene.groups?.length)return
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
  if(!p?.cert.has(id)||p.frame!==frame)return null
  const result=project(p.top,{closed:[id],certificate:p.cert,scope:localScope(p.top,id),frame})
  if(result.unavailable.has(id)||!result.summaries.has(id))return null
  return {projection:result,answer:result.summaries.get(id)}
 }
 return {prepare,projection}
}
