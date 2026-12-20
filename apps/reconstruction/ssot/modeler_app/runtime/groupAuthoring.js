import {editGroups} from '../../shared/groupAuthoring.js'
export function previewGroupEdit(core,operation){
 const before=core.document.get()
 if(!before||core.work.getContext())throw Error('単体図の編集のみ対応')
 const r=editGroups(before,operation)
 const locks=new Set(core.lock.list())
 for(const id of r.changed)if(locks.has(id))throw Error('ロック中の所属・群は変更できません')
 if(!core.validator.validate(r.scene))throw Error('群の形式または参照検査に失敗しました')
 return {...r,token:JSON.stringify([core.document.getEpoch(),before,operation,r.changed])}
}
export function commitGroupEdit(core,operation,token){
 const r=previewGroupEdit(core,operation)
 if(r.token!==token)throw Error('検査後に編集が変更されました')
 core.document.update(()=>r.scene)
 return r
}
