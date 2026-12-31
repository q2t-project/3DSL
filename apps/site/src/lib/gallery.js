import {draw} from './draw.js';
import {preview} from './timeline.js';
const models=JSON.parse(document.getElementById('cards').dataset.models);
const cards=[...document.querySelectorAll('#cards .work')], panels=cards.map(c=>c.querySelector('.model')), buttons=[...document.querySelectorAll('[data-mode]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let mode='off', hover=-1, focus=-1, active=[], frame=0, previous=0, elapsed=0, picked=-1, ranked=[], queued=false;
const times=cards.map(()=>0);
function choose(reset=false){
  if(mode==='off'||document.hidden||!ranked.length){active=[];return}
  if(mode==='all'){active=ranked.map(o=>o.i);return}
  let next=[focus,hover].find(i=>ranked.some(v=>v.i===i));
  if(next==null){
    const r=ranked[0], row=ranked.filter(o=>Math.abs(o.y-r.y)<3);
    if(reset||!row.some(o=>o.i===picked)){
      let k=row[0].i;
      picked=row[Math.floor(k/row.length)%row.length].i;
      elapsed=0;
    }
    next=picked;
  }
  active=[next]
}
function position(){
  queued=false;
  ranked=panels.map((p,i)=>{const b=p.getBoundingClientRect();return {i,y:(b.top+b.bottom)/2,x:(b.left+b.right)/2,vis:(Math.min(b.bottom,innerHeight)-Math.max(b.top,0))/b.height}})
   .filter(o=>o.vis>.25).sort((a,b)=>Math.abs(a.y-innerHeight/2)-Math.abs(b.y-innerHeight/2)||Math.abs(a.x-innerWidth/2)-Math.abs(b.x-innerWidth/2));
  choose(); start();
}
function queue(){if(!queued){queued=true;requestAnimationFrame(position)}}
function start(){if(!frame&&active.length){previous=0;frame=requestAnimationFrame(step)}}
function step(now){
  frame=0;
  if(!active.length||document.hidden||mode==='off')return;
  if(!previous||now-previous>=1000/24-1){
    const dt=previous?Math.min(85,now-previous):0;
    previous=now;
    if(mode==='one'&&hover===-1&&focus===-1){
      elapsed+=dt;
      if(elapsed>=15000){
        const top=ranked[0].y,row=ranked.filter(o=>Math.abs(o.y-top)<3);
        picked=row[(row.findIndex(o=>o.i===picked)+1)%row.length].i;
        elapsed=0;choose();
      }
    }
    for(let i of active){
      times[i]+=dt;
      draw(models[i],times[i]/(preview.duration+(i%5)*preview.variation)+((i*preview.stagger)%1),panels[i]);
    }
  }
  frame=requestAnimationFrame(step);
}
function select(v){
  mode=v;if(v!=="all")panels.forEach((p,i)=>draw(models[i],0,p));buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===v)));position();
}
buttons.forEach(b=>b.onclick=()=>select(b.dataset.mode));
cards.forEach((card,i)=>{
  card.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){hover=i;choose();start()}});
  card.addEventListener('pointerleave',()=>{if(hover===i){hover=-1;choose()}});
  card.addEventListener('focus',()=>{focus=i;position()});
  card.addEventListener('blur',()=>{focus=-1;choose()})
});
window.addEventListener('scroll',queue,{passive:true});window.addEventListener('resize',queue);
document.addEventListener('visibilitychange',position);window.addEventListener('pageshow',position);
reduced.addEventListener('change',()=>{if(reduced.matches)select('off')});
document.querySelector('#works .motion').hidden=false;
select(reduced.matches?'off':'all');
