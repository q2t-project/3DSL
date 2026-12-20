import {indexGroups,uri,usesG2,geometryPositions,endpointPosition} from './groups.js'
const has=(s,id)=>s.has(id)
const equal=(a,b)=>a&&b&&a.size===b.size&&[...a].every(i=>b.has(i))
const bindings=s=>new Set([
 ...s.groups?.filter(g=>g.comparison_ref).map(g=>g.id)||[],
 ...s.comparisons?.map(c=>c.subject_group_ref).filter(Boolean)||[],
 ...s.lines?.flatMap(l=>Object.values(l.signification?.group_ends||{}).map(x=>x.group_ref))||[]
])
// A group referenced as a subject or backed by a comparison cannot silently
// change its extension. A parent can be reorganized if its closure is unchanged.
export function validateGroupTransition(before,after){
 const a=indexGroups(before),b=indexGroups(after)
 for(const id of bindings(before)){
  if(!equal(a.get(id),b.get(id)))throw Error('照合・全体指定のある群の構成変更には根拠記録の再検討が必要です: '+(before.groups.find(g=>g.id===id)?.label||id))
 }
 return {a,b}
}
export function editGroups(scene,operation){
 const s=structuredClone(scene)
 if(!usesG2(s)){
  if(s.document_meta?.schema_uri!=='https://3dsl.jp/schemas/release/v2.0.0/3DSS.schema.json#v2.0.0'||operation.kind!=='create'||!operation.upgrade)throw Error('v2.1.0への移行を明示してください')
  s.document_meta.schema_uri=uri
 }
 s.groups??=[]
 const {kind,id}=operation,current=s.groups.find(g=>g.id===id)
 if(kind==='create'||kind==='replace'){
  if((kind==='create')===!!current)throw Error('群IDが重複、または対象がありません')
  const g={...(current||{}),id,label:operation.label?.trim()}
  for(const k of ['description','representative_ref','element_refs','group_refs']){
   const v=operation[k];delete g[k]
   if(Array.isArray(v)?v.length>0:typeof v==='string'&&v.trim())g[k]=structuredClone(v)
  }
  if(current)s.groups[s.groups.indexOf(current)]=g
  else s.groups.push(g)
 }else if(kind==='bind-end'){
  const line=s.lines?.find(l=>l.meta.uuid===operation.line_ref)
  if(!line||!['end_a','end_b'].includes(operation.end))throw Error('線と端点を指定してください')
  const old=line.signification?.group_ends?.[operation.end]
  if(operation.group_ref){
   if(!operation.basis?.trim())throw Error('群全体への述語である根拠を入力してください')
   ;(line.signification??={}).group_ends??={}
   line.signification.group_ends[operation.end]={group_ref:operation.group_ref,basis:operation.basis.trim()}
  }else{
   if(!old)throw Error('解除する全体指定がありません')
   delete line.signification.group_ends[operation.end]
   if(!Object.keys(line.signification.group_ends).length)delete line.signification.group_ends
  }
 }else if(kind==='dissolve'){
  if(!current)throw Error('対象群がありません')
  // Replace only the parent reference being removed. Existing shared
  // members remain unique, and no scene element is deleted.
  for(const g of s.groups)if(g.group_refs?.includes(id)){
   g.element_refs=[...new Set([...(g.element_refs||[]),...(current.element_refs||[])])]
   g.group_refs=[...new Set(g.group_refs.flatMap(k=>k===id?current.group_refs||[]:[k]))]
   for(const k of ['element_refs','group_refs'])if(!g[k].length)delete g[k]
  }
  s.groups=s.groups.filter(g=>g.id!==id)
  if(!s.groups.length)delete s.groups
 }else throw Error('未知の操作')
 const {a,b}=validateGroupTransition(scene,s)
 const changed=new Set()
 if(kind==='bind-end'){
  const l=s.lines.find(l=>l.meta.uuid===operation.line_ref)
  changed.add(operation.line_ref)
  for(const side of ['end_a','end_b'])if(l.appearance[side]?.ref)changed.add(l.appearance[side].ref)
  if(operation.group_ref)changed.add(operation.group_ref)
  const oldGroup=scene.lines.find(l=>l.meta.uuid===operation.line_ref)?.signification?.group_ends?.[operation.end]?.group_ref
  if(oldGroup)changed.add(oldGroup)
 }
 for(const k of new Set([...a.keys(),...b.keys()])){
  const before=scene.groups?.find(g=>g.id===k),after=s.groups?.find(g=>g.id===k)
  if(JSON.stringify(before)!==JSON.stringify(after)||!equal(a.get(k),b.get(k))){
   changed.add(k)
   for(const i of a.get(k)||[])if(!has(b.get(k)||new Set(),i))changed.add(i)
   for(const i of b.get(k)||[])if(!has(a.get(k)||new Set(),i))changed.add(i)
  }
 }
 return {scene:s,changed:[...changed]}
}

// The same invariant runs at the core entry point for ordinary bare-scene
// editors. Only changed geometry is inspected, preserving fixed old drawings.
export function validateStudyChange(before,after){
 if(usesG2(before)&&!usesG2(after))throw Error('v2.1.0の情報を暗黙に除去できません')
 validateGroupTransition(before,after)
 const a=geometryPositions(before),b=geometryPositions(after),old=new Map((before.lines||[]).map(l=>[l.meta.uuid,l]))
 for(const l of after.lines||[]){
  const prev=old.get(l.meta.uuid),ap=l.appearance
  const pair=[endpointPosition(after,ap.end_a,b),endpointPosition(after,ap.end_b,b)]
  const previous=prev?[endpointPosition(before,prev.appearance.end_a,a),endpointPosition(before,prev.appearance.end_b,a)]:[]
  const sense=l.signification?.sense,caption=ap.caption_text
  const directionChanged=sense!==prev?.signification?.sense||
    JSON.stringify(ap.arrow)!==JSON.stringify(prev?.appearance.arrow)||
    JSON.stringify(caption?.pose)!==JSON.stringify(prev?.appearance.caption_text?.pose)||
    caption?.writing_mode!==prev?.appearance.caption_text?.writing_mode
  if(JSON.stringify(pair)===JSON.stringify(previous)&&ap.line_type===prev?.appearance.line_type&&!directionChanged)continue
  if(pair.every(v=>Array.isArray(v)&&v.length===3)){
   const delta=pair[1].map((x,j)=>Math.sign(x-pair[0][j]))
   if(ap.line_type!=='straight'||delta.filter(Boolean).length!==1)throw Error('関係線の直交性に違反: '+l.meta.uuid)
   if(prev&&JSON.stringify([ap.end_a,ap.end_b])===JSON.stringify([prev.appearance.end_a,prev.appearance.end_b])&&
      previous.every(v=>Array.isArray(v)&&v.length===3)&&previous.length===2&&
      JSON.stringify(previous[1].map((x,j)=>Math.sign(x-previous[0][j])))!==JSON.stringify(delta))
     throw Error('関係線の方向変更には独立した関係編集が必要です')
   if(sense==='a_to_b'||sense==='b_to_a'){
    const sign=sense==='a_to_b'?1:-1,placement=sign===1?'end_b':'end_a'
    if(ap.arrow?.placement!==placement)throw Error('矢印と関係方向が一致しません: '+l.meta.uuid)
    if(caption?.writing_mode==='vertical-rl'&&
       !delta.every((x,j)=>caption?.pose?.up?.[j]===x*sign))
       throw Error('縦書き字頭と矢印が一致しません: '+l.meta.uuid)
   }
  }
 }
}
