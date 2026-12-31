import {sample,ease,preview} from './timeline.js';
export function draw(m,phase,host){
  const smooth=x=>ease(Math.max(0,Math.min(1,x)));
  const {pose:[wide,turn,lift],lights:[[edge,progress]],phase:t}=sample({...preview,links:m.links},phase*preview.duration);
  const rad=Math.PI/180, a=(m.az+4*Math.sin(6.283*t)+(m.idx%2?-33:31)*turn)*rad, e=(m.el+2*Math.sin(12.566*t)+lift+wide*5*Math.sin(t*6.283))*rad;
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e),r=x=>Math.round(x*100)/100;
  const project=([x,y,z])=>[100+m.x-x*ca+y*sa,76+m.y+(x*sa+y*ca)*se-z*ce,(x*sa+y*ca)*ce+z*se];
  const ps=m.nodes.map(n=>project(n[0])), pair=(x,y)=>r(x)+','+r(y), line=(x,y,u,v)=>'M'+pair(x,y)+'L'+pair(u,v);
  let layers=['','','','','',''], geom=new Map();
  const path=(layer,color,style,d)=>{
    let k=layer+'|'+color+'|'+style; geom.set(k,(geom.get(k)||'')+d);
  };
  const size=shape=>shape==='none'?0:shape==='corona'?4.3:3.25;
  function occupied(k,dx,dy,len){
    const [,n,z,,face,shape]=m.nodes[k];
    const margin=size(shape)+1.6;
    if(!n)return margin;
    const vx=dx/(face?sa:ca),vy=(dy-(face?ca*se:-sa*se)*vx)/ce;
    if(vy>=0)return margin;
    const gap=shape==='none'?4:6.5;
    const end=(gap+z*1.04)/-vy, side=(z*[...n].reduce((sum,ch)=>sum+(ch.charCodeAt(0)>255?.5:.31),0)+1)/Math.max(.0001,Math.abs(vx));
    if(side<gap/-vy)return margin;
    return Math.max(margin,Math.min(len*.82,side,end));
  }
  for(const [i,j,c,st,hi,arr] of m.edges){
    let [x,y,z]=ps[i],[u,v,w]=ps[j],len=Math.hypot(u-x,v-y);
    if(!hi&&(Math.min(x,u)>202||Math.max(x,u)<-2||Math.min(y,v)>154||Math.max(y,v)<-2))continue;
    if(len<.3)continue;
    const dx=(u-x)/len,dy=(v-y)/len;
    const cls=st==='dashed'?'dash':st==='dotted'?'dot':'';
    path(hi?2:0,c,cls,line(x,y,u,v));
    if(hi&&arr&&len>13){
      const start=occupied(i,dx,dy,len),stop=len-occupied(j,-dx,-dy,len);
      const t=Math.min(.85,Math.max(.15,(start+(stop-start)*(m.id===26112201?.69:.59))/len));
      const ax=x+(u-x)*t,ay=y+(v-y)*t,h=Math.min(7,len*.28);
      path(3,c,'tri','M'+pair(ax+dx*h*.6,ay+dy*h*.6)+'L'+pair(ax-dx*h*.58-dy*h*.44,ay-dy*h*.58+dx*h*.44)+'L'+pair(ax-dx*h*.58+dy*h*.44,ay-dy*h*.58-dx*h*.44)+'Z');
    }
  }
  for (let i=0;i<m.nodes.length;i++){
    let [[xx,yy,zz],n,z,c,face,shape,hi]=m.nodes[i], [x,y,dist]=ps[i];
    if(!hi&&(x<-3||x>203||y<-3||y>155))continue;
    let scale=hi?size(shape):Math.max(.82,Math.min(2.05,1.45+dist*.0035));
    if(shape!=='none'&&shape){
      let p=pair(x,y),d='';
      if(shape==='box' || shape==='pyramid'){
        const pt=(i,j,k)=>pair(x+scale*(-i*ca+j*sa),y+scale*((i*sa+j*ca)*se-k*ce));
        let i=Math.sign(sa)||1,j=Math.sign(ca)||1;
        const A=pt(i,j,1),B=pt(-i,j,1),C=pt(-i,-j,1),D=pt(i,-j,1),E=pt(i,j,-1),F=pt(-i,j,-1),G=pt(i,-j,-1),T=pt(0,0,1.55);
        d=shape==='box'?'M'+[C,B,F,E,G,D].join('L')+'Z':'M'+[T,F,E,G].join('L')+'Z';
        if(hi)layers[4]+='<path fill="'+c+'" d="'+d+'"/><path fill="#fff" opacity=".54" d="M'+(shape==='box'?[A,B,C,D]:[T,F,E]).join('L')+'Z"/><path fill="#050b12" opacity=".38" d="M'+(shape==='box'?[A,D,G,E]:[T,G,E]).join('L')+'Z"/>';
      } else {
        let u=r(scale);
        d='M'+pair(x-u,y)+'a'+u+','+u+' 0 1,0 '+(u*2)+',0a'+u+','+u+' 0 1,0 '+(-u*2)+',0';
        if(hi)layers[4]+=(shape==='corona'?'<circle cx="'+r(x)+'" cy="'+r(y)+'" r="4.4" stroke="'+c+'" fill="#000" stroke-width="1.6"/><circle cx="'+r(x)+'" cy="'+r(y)+'" r="1.45" fill="'+c+'"/>':'<path fill="'+c+'" d="'+d+'"/><circle fill="url(#ball)" r="'+u+'" cx="'+r(x)+'" cy="'+r(y)+'"/>');
      }
      if(!hi)path(1,c,'small',d);
    }
    if(!n)continue;
    const bx=face?sa:ca, by=face?ca*se:-sa*se;
    const trans='matrix('+[bx,by,0,ce,x,y].map(k=>Math.round(k*1000)/1000).join(' ')+')';
    let yy0=shape==='none'?-z*.55-4:-z*.55-6.5;
    if(m.id===26120901||m.id===26122002)c='#'+c.slice(1).match(/../g).map(t=>Math.min(255,Math.round(parseInt(t,16)*1.38)).toString(16).padStart(2,'0')).join('');
    const label='<text transform="'+trans+'" x="0" y="'+yy0+'" font-size="'+z+'" fill="'+c+'" dominant-baseline="central" text-anchor="middle">'+n.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</text>';
    layers[5]+=label;
  }
  for(let [key,d] of geom){
    let [k,c,cls]=key.split('|');
    layers[k]+='<path '+(k==0||k==2?'stroke':'fill')+'="'+c+'" class="'+cls+'" d="'+d+'"/>';
  }
  let inner=layers.map((l,i)=>'<g class="l'+i+'">'+l+'</g>').join('');
  const cloud=m.cloud.map(project),xs=cloud.map(p=>p[0]),ys=cloud.map(p=>p[1]);
  let lo=Math.min(...xs),hi=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
  const fit=Math.min(186/(hi-lo),136/(bottom-top),.89), scale=Math.pow(fit,wide);
  const k=(1-scale)/(1-fit),ox=100*(1-scale)+(100-(lo+hi)/2)*fit*k,oy=76*(1-scale)+(76-(top+bottom)/2)*fit*k;
  const map=([x,y])=>[ox+x*scale,oy+y*scale];
  let bg='',glow='';
  if(wide>.001){
    const p=cloud.map(map), groups={};
    for(let [i,j,c] of m.net){
      let [x,y]=p[i],[u,v]=p[j];if(Math.min(x,u)>201||Math.max(x,u)<0||Math.min(y,v)>153||Math.max(y,v)<0)continue;
      c=c||'#a5c5dd';groups[c]=(groups[c]||'')+line(x,y,u,v)
    }
    bg='<g opacity="'+smooth(wide*2)+'">'+Object.entries(groups).map(([c,d])=>'<path fill="none" stroke="'+c+'" stroke-opacity=".6" stroke-width="1" d="'+d+'"/>').join('')+'<path fill="none" stroke="#d8eeff" stroke-linecap="round" stroke-width="2.45" d="'+p.filter(([x,y])=>x>=0&&x<=200&&y>=0&&y<=152).map(([x,y])=>line(x,y,x+.02,y)).join('')+'"/></g>';
  }
  const [i,j,c]=m.edges[edge], [x,y]=map(ps[i]),[u,v]=map(ps[j]);
  const xx=x+(u-x)*progress,yy=y+(v-y)*progress;
  glow='<g opacity="'+Math.min(1,progress*9,(1-progress)*9)+'"><path stroke="'+c+'" opacity=".38" stroke-width="3" d="'+line(x,y,xx,yy)+'"/><circle cx="'+xx+'" cy="'+yy+'" r="11" fill="url(#light)"/><circle cx="'+xx+'" cy="'+yy+'" r="2" fill="white"/></g>';
  const group=i=>'<g class="l'+i+'">'+layers[i]+'</g>';
  inner=bg+'<g transform="translate('+ox+' '+oy+') scale('+scale+')"><g opacity="'+(1-smooth(wide*1.6))+'">'+group(0)+group(1)+'</g>'+group(2)+group(3)+group(4)+'<g opacity="'+(1-smooth(wide*3.5))+'">'+group(5)+'</g></g>'+glow;
  if(host){host.innerHTML=inner;return}
  return inner;
}

