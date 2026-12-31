import spec from './presentation.json' with { type: 'json' };
export const {tour, preview} = spec;
export const ease = x => x*x*(3-2*x);
export function progress(t,start,end) {
  return Math.max(0,Math.min(1,(t-start)/(end-start)));
}
export function sample(track,ms,interpolate) {
  const {frames,duration,loop}=track;
  const time=loop ? ((ms%duration)+duration)%duration : Math.min(duration,Math.max(0,ms));
  const phase=time/duration;
  const t=phase*frames.at(-1)[0];
  const i=frames.findIndex((f,i)=>i>0 && f[0]>=t);
  const a=frames[i-1], b=frames[i];
  const f=ease(progress(t,a[0],b[0]));
  const pose=interpolate ? interpolate(a.slice(1),b.slice(1),f)
    : a.slice(1).map((v,j)=>v+(b[j+1]-v)*f);
  const lights=[];
  for(const [id,start,end,travel] of track.lights??[]){
    if(time>=start && time<end) lights.push([id,ease(progress(time,start,start+(end-start)*travel))]);
  }
  if(track.cycles){
    const step=phase*track.cycles*track.links.length;
    lights.push([track.links[Math.floor(step)%track.links.length],step%1]);
  }
  return {pose,lights,phase};
}
if(spec.version!==1) throw Error('Unsupported presentation');
for(const track of [tour,preview]){
  if(!(track.duration>0) || track.frames[0][0]!==0 || track.frames.length<2 ||
    track.frames.some((f,i)=>f.length!==track.frames[0].length || !f.every(Number.isFinite) ||
      (i && f[0]<=track.frames[i-1][0]))) throw Error('Invalid presentation frames');
}
