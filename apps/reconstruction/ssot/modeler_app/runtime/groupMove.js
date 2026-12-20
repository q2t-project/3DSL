import {planWholeMove} from './groupEditGuard.js'
import {validateG2} from '../../shared/groups.js'
export function previewMove(core,ids,delta,options={}){
 const p=planWholeMove(core,ids,delta,options)
 const token=JSON.stringify([core.document.getEpoch(),core.document.get(),ids,delta,p])
 return {...p,token}
}
export function commitMove(core,ids,delta,options,token,reviewed=false){
 const p=previewMove(core,ids,delta,options)
 if(p.status==='blocked'||token!==p.token||(p.status==='review'&&!reviewed))throw Error('停止・未確認・試算後の変更')
 const moved=new Set(p.moved)
 core.document.update(d=>{
  for(const o of [...d.points,...d.surfaces||[],...d.aux||[]])if(moved.has(o.meta.uuid))o.appearance.position=(o.appearance.position||[0,0,0]).map((v,j)=>v+delta[j])
  validateG2(d)
 })
 return p
}
