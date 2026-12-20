import {attachGroupBinding} from './groupBindingPanel.js'
import {attachGroupAuthoring} from './groupAuthoringPanel.js'
import {previewMove,commitMove} from '../runtime/groupMove.js'
import {indexGroups} from '../../shared/groups.js'
export function groupPanel(hub){
 const c=hub.core,box=document.createElement('div')
 box.id='g2';box.hidden=true
 box.innerHTML='<label>群 <select id="g2id"></select></label> <button class="btn" id="g2select">全体選択</button> <select aria-label="移動方向" id="g2delta"></select> <button class="btn" id="g2plan">移動検査</button> <button class="btn" disabled id="g2commit">確認して移動</button> <span role="status" id="g2msg"></span>'
 document.querySelector('.model-head').append(box)
 const el=k=>box.querySelector('#g2'+k),g=el('id'),dir=el('delta'),msg=el('msg')
 for(const d of ['X＋1','X−1','Y＋1','Y−1','Z＋1','Z−1'])dir.add(new Option(d,dir.length))
 const reset=()=>{el('commit').disabled=true;msg.textContent=''}
 function update(){
 reset()
 const s=c.document.get(),last=g.value
 box.hidden=!s?.groups?.length||!!c.work.getContext()
 if(box.hidden)return
 const ix=indexGroups(s)
 g.replaceChildren(...s.groups.map(x=>new Option(x.label+'（'+ix.get(x.id).size+'）',x.id)))
 if(ix.has(last))g.value=last
 }
 g.onchange=dir.onchange=reset
 el('select').onclick=()=>{reset();const ids=indexGroups(c.document.get()).get(g.value)
 c.selection.set([...ids]);msg.textContent=ids.size+'要素を指定'}
 const args=()=>[c,[g.value],[0,1,2].map(i=>i===Math.floor(+dir.value/2)?(+dir.value%2?-1:1):0),{scopeIds:c.uiState.get().explorationScope}]
 let token
 el('plan').onclick=()=>{
 reset()
 try{
 const p=previewMove(...args());token=p.token
 const names={axis:'直交違反',tie:'座標一致を要確認',projection:'数量投影',frame:'表示番号が異なる',scope:'範囲外',locked:'ロック',hidden:'非表示','geometry-only':'形状移動の意味を確認',unsupported:'未対応の補助形状'}
 const reasons=[...new Set([...p.errors,...p.review].map(x=>names[x.code]||x.code))]
 msg.textContent=(p.status==='blocked'?'停止':'要確認')+'・'+p.moved.length+'要素　'+reasons.join('、')+(p.affected.length?' 共有群あり':'')
 el('commit').disabled=p.status==='blocked'
 }catch(e){msg.textContent=e.message}
 }
 el('commit').onclick=()=>{try{commitMove(...args(),token,true);msg.textContent='移動済み'}catch(e){reset();msg.textContent=e.message}}
 hub.on('document',update);hub.on('uistate',reset);update()
 attachGroupAuthoring(hub,document.querySelector('.model-head'))
 attachGroupBinding(hub,document.querySelector('.model-head'))
}
