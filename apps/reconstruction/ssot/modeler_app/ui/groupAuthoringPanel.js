import {previewGroupEdit,commitGroupEdit} from '../runtime/groupAuthoring.js'
import {indexGroups,usesG2} from '../../shared/groups.js'
export function attachGroupAuthoring(hub,host){
 const core=hub.core,details=document.createElement('details')
 details.id='ga';details.hidden=true
 details.innerHTML='<summary>群の作成・編集・解除</summary><div class="ga-form"><label>編集対象 <select id="ga-id" aria-label="編集する群"></select></label><label>名称 <input id="ga-label" aria-label="群の名称"></label><label>説明 <textarea id="ga-description" rows="2"></textarea></label><div class="ga-actions"><button id="ga-add" type="button">図の選択を構成に追加</button><button id="ga-members" type="button">構成を選択</button></div><div id="ga-list" class="ga-list"></div><label>子群を追加 <select id="ga-child"></select></label><div id="ga-kids" class="ga-list"></div><label>代表点 <select id="ga-rep"></select></label><p id="ga-evidence"></p><label id="ga-upgrade-row"><input type="checkbox" id="ga-upgrade"> 3DSS v2.1.0へ移行する（書出しは別ファイル）</label><div class="ga-actions"><button id="ga-preview" type="button">変更を検査</button><button id="ga-save" disabled type="button">確定</button><button id="ga-dissolve" type="button">解除を検査</button></div><p id="ga-message" role="status"></p></div>'
 host.append(details)
 const $=k=>details.querySelector('#ga-'+k)
 const scene=()=>core.document.get()
 const option=(v,label)=>new Option(label,v)
 let elems=[],kids=[],token=null,op=null,draftId=null
 function reset(){token=null;op=null;$('save').disabled=true;$('message').textContent=''}
 const names=()=>new Map(['points','lines','surfaces','aux'].flatMap(k=>(scene()[k]||[]).map(o=>[o.meta.uuid,o.signification?.name||o.signification?.caption||o.meta.uuid])))
 function refreshMembers(){
  const ns=names(),gmap=new Map((scene().groups||[]).map(g=>[g.id,g])),rep=$('rep').value
  function render(k,list,dict){
   $(k).replaceChildren(...list.map(id=>{
     const row=document.createElement('div'),button=document.createElement('button')
     const text=document.createElement('span');text.textContent=dict(id);button.type='button';button.textContent='外す';button.setAttribute('aria-label',dict(id)+'を外す')
     button.onclick=()=>{list.splice(list.indexOf(id),1);reset();refreshMembers()};row.append(text,button);return row
   }))
  }
  render('list',elems,id=>ns.get(id)||id)
  render('kids',kids,id=>gmap.get(id)?.label||id)
  const ix=indexGroups(scene()),members=new Set(elems)
  for(const k of kids)for(const i of ix.get(k)||[])members.add(i)
  $('rep').replaceChildren(option('','指定しない'),...scene().points.filter(p=>members.has(p.meta.uuid)).map(p=>option(p.meta.uuid,ns.get(p.meta.uuid))))
  if(members.has(rep))$('rep').value=rep
  $('child').replaceChildren(option('','選択'),...[...gmap.values()].filter(g=>g.id!==$('id').value&&!kids.includes(g.id)).map(g=>option(g.id,g.label)))
 }
 function load(){
  reset();const g=scene()?.groups?.find(g=>g.id===$('id').value)
  draftId=g?.id||crypto.randomUUID()
  elems=[...g?.element_refs||[]];kids=[...g?.group_refs||[]]
  $('label').value=g?.label||'';$('description').value=g?.description||''
  $('upgrade').checked=false;$('upgrade-row').hidden=usesG2(scene())
  $('dissolve').disabled=!g
  $('evidence').textContent=g?.comparison_ref?'比較根拠あり。変更時に参照を維持します。':''
  refreshMembers();$('rep').value=g?.representative_ref||''
 }
 function update(){
  const s=scene(),v=$('id').value
  details.hidden=!s||!!core.work.getContext()
  if(details.hidden)return
  $('id').replaceChildren(option('','新しい群'),...(s.groups||[]).map(g=>option(g.id,g.label)))
  if(s.groups?.some(g=>g.id===v))$('id').value=v
  load()
 }
 $('id').onchange=load
 for(const k of ['label','description','rep','upgrade'])$(k).oninput=reset
 $('add').onclick=()=>{reset();elems=[...new Set([...elems,...core.selection.get()])];refreshMembers()}
 $('members').onclick=()=>{const ix=indexGroups(scene());core.selection.set([...new Set([...elems,...kids.flatMap(k=>[...ix.get(k)||[]])])])}
 $('child').onchange=()=>{if($('child').value){kids.push($('child').value);reset();refreshMembers()}}
 function preview(kind){
  reset()
  try{
   const command=kind==='dissolve'?{kind,id:draftId}:{kind,id:draftId,label:$('label').value,description:$('description').value,element_refs:[...elems],group_refs:[...kids],representative_ref:$('rep').value,upgrade:$('upgrade').checked}
   const p=previewGroupEdit(core,command);op=command;token=p.token;$('save').disabled=false
   $('message').textContent=kind==='dissolve'?'解除可能。元の要素と親の展開後の所属を維持します。入れ子の意味が変わらないか確認して確定してください。':'参照検査合格。構成・名称・記述が表す意味を確認して確定してください。'
  }catch(e){$('message').textContent=e.message}
 }
 $('preview').onclick=()=>preview($('id').value?'replace':'create')
 $('dissolve').onclick=()=>preview('dissolve')
 $('save').onclick=()=>{try{const cmd=op;commitGroupEdit(core,cmd,token);if(cmd.kind!=='dissolve'){$('id').value=cmd.id;load()}$('message').textContent='確定しました。Undoで戻せます。'}catch(e){reset();$('message').textContent=e.message}}
 hub.on('document',update);hub.on('lock',reset);update()
}
