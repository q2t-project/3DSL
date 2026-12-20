import {previewGroupEdit,commitGroupEdit} from '../runtime/groupAuthoring.js';
import {indexGroups} from '../../shared/groups.js';

// A relation's physical endpoint stays fixed: this editor only sets its semantic subject.
export function attachGroupBinding(hub,host){
 const core=hub.core,box=document.createElement('details');box.id='gb';box.hidden=true;
 box.innerHTML='<summary>群全体への関係</summary><div class="ga-form"><p>実端点は動かさず、述語の対象を指定します。</p><label>関係線 <select id="gb-line"></select></label><label>実端点 <select id="gb-end"><option value="end_a">A</option><option value="end_b">B</option></select></label><label>対象 <select id="gb-group"></select></label><label>全体について述べる根拠 <textarea id="gb-basis" rows="2"></textarea></label><div class="ga-actions"><button id="gb-preview">検査</button><button id="gb-save" disabled>確定</button></div><p id="gb-msg" role="status"></p></div>';
 host.append(box);const $=k=>box.querySelector('#gb-'+k);let token,operation;
 function reset(){token=null;$('save').disabled=true;$('msg').textContent='';}
 function setChoices(){
  reset();const s=core.document.get(),l=s.lines.find(x=>x.meta.uuid===$('line').value),side=$('end').value;
  const old=l?.signification?.group_ends?.[side],points=new Map(s.points.map(p=>[p.meta.uuid,p.signification?.name||p.meta.uuid]));
  for(const o of $('end').options){const ref=l?.appearance?.[o.value]?.ref;o.textContent=(o.value==='end_a'?'A':'B')+' '+(points.get(ref)||'点以外');}
  const port=l?.appearance?.[side]?.ref,other=l?.appearance?.[side==='end_a'?'end_b':'end_a']?.ref,ix=indexGroups(s);
  $('group').replaceChildren(new Option('実端点そのもの',''),...(s.groups||[]).filter(g=>points.has(port)&&points.has(other)&&ix.get(g.id).has(port)&&!ix.get(g.id).has(other)).map(g=>new Option(g.label,g.id)));
  $('group').value=old?.group_ref||'';$('basis').value=old?.basis||'';
 }
 function update(){
  reset();const s=core.document.get(),selected=$('line').value;
  box.hidden=!s?.groups?.length||!s?.lines?.length||!!core.work.getContext();if(box.hidden)return;
  $('line').replaceChildren(...s.lines.map(l=>new Option(l.signification?.caption||l.meta.uuid,l.meta.uuid)));
  if(s.lines.some(l=>l.meta.uuid===selected))$('line').value=selected;setChoices();
 }
 for(const k of ['line','end'])$(k).onchange=setChoices;
 for(const k of ['group','basis'])$(k).oninput=reset;
 $('preview').onclick=()=>{reset();try{operation={kind:'bind-end',line_ref:$('line').value,end:$('end').value,group_ref:$('group').value,basis:$('basis').value};token=previewGroupEdit(core,operation).token;$('save').disabled=false;$('msg').textContent='参照検査合格。対象・述語・根拠を確認して確定してください。';}catch(e){$('msg').textContent=e.message;}};
 $('save').onclick=()=>{try{commitGroupEdit(core,operation,token);$('msg').textContent='確定しました。Undoで戻せます。';}catch(e){reset();$('msg').textContent=e.message;}};
 hub.on('document',update);hub.on('lock',reset);update();
}
