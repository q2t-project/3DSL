const button = document.querySelector('#library-motion-toggle');
const cards = [...document.querySelectorAll('[data-library-id]')];
const prefs = matchMedia('(prefers-reduced-motion: reduce)');
let manual = null, blocked = false, current = null, video = null, frame = 0, timer = 0, active = true;
const enabled = () => active && !document.hidden && !blocked && (manual ?? !prefs.matches);
function label() {
  button.textContent = enabled() ? '動きを止める' : '動かす';
  button.setAttribute('aria-pressed', String(enabled()));
}
function stop() {
  clearTimeout(timer);
  if (!video) return;
  const old = video; video = null;
  old.pause(); old.remove(); old.removeAttribute('src'); old.load();
}
function start() {
  if (!enabled() || !current || video || !current.isConnected) return;
  const v = document.createElement('video');
  v.muted = v.defaultMuted = true; v.loop = true; v.playsInline = true;
  v.setAttribute('aria-hidden','true'); v.tabIndex=-1; v.disablePictureInPicture=true;
  video = v; current.append(v);
  const fail = () => { if(video === v){blocked=true; stop(); label();} };
  v.addEventListener('playing', () => {if (video===v && enabled()) v.dataset.playing=''; else v.pause();});
  v.addEventListener('error', fail, {once:true});
  v.src = current.dataset.video;
  v.play().catch(error => {if (error.name !== 'AbortError') fail();});
}
function check() {
  frame = 0;
  const vv = window.visualViewport;
  const top = vv?.offsetTop || 0, height = vv?.height || innerHeight, center = top + height/2;
  const visibleTop = Math.max(top, document.querySelector('.library-header')?.getBoundingClientRect().bottom || 0);
  const visible = cards.filter(c => !c.hidden).map(c => c.querySelector('.motion-stage')).filter(Boolean).map(stage => ({stage, rect:stage.getBoundingClientRect()})).filter(({rect}) => rect.height && rect.bottom>visibleTop && rect.top<top+height).map(({stage,rect})=>({stage,d:Math.abs((rect.top+rect.bottom)/2-center)})).sort((a,b)=>a.d-b.d);
  const old = visible.find(v=>v.stage===current);
  const nearest = old && old.d < (visible[0]?.d ?? Infinity)+10 ? old.stage : visible[0]?.stage;
  const next = nearest?.hasAttribute('data-motion') ? nearest : null;
  if (next !== current) {stop(); current=next;}
  if (!enabled()) stop();
  else if(current && !video){clearTimeout(timer);timer=setTimeout(start,130);}
}
function schedule(){if(!frame)frame=requestAnimationFrame(check);}
function sync(){label();if(!enabled())stop();schedule();}
if (button && cards.some(c=>c.querySelector('[data-motion]'))) {
  button.hidden=false; button.addEventListener('click',()=>{manual=!enabled();blocked=false;sync();});
  for(const event of ['scroll','resize','library-cards-change']) addEventListener(event,schedule,{passive:true});
  if(window.visualViewport) for(const event of ['scroll','resize']) visualViewport.addEventListener(event,schedule,{passive:true});
  document.addEventListener('visibilitychange',sync);
  prefs.addEventListener('change',sync);
  addEventListener('pagehide',()=>{active=false;stop();});
  addEventListener('pageshow',()=>{active=true;sync();});
  document.querySelector('#cards').addEventListener('click',e=>{if(e.target.closest('a'))stop();});
  sync();
}
