// Display-only adaptation of the six live readers. Do not use on fixed downloads.
// The source models, view/state contracts and scripted geometry remain the originals.
const palettes = {
  '26111901': { page:['#f6f5f0'], surface:['#fafaf6','#fbfbf7','#e9ede8','#f8faf6'], control:['#fff'], active:['#21483d'], diagram:['#17232c','#17232ce8'] },
  '26112101': { page:['#f5f4ef'], surface:['#e5efe9'], control:['#fff'], active:['#294d44'], diagram:['#fcfbf7','#101623'] },
  '26112201': { page:['#0b1b19'], surface:['#243e34'], control:['#132b25'], active:['#d6dfca','#e4ecd8'], diagram:['#102521'] },
  '26120301': { page:['#f8f7f1'], surface:['#fcfbf6','#f4f4ec','#eaf0e8','#e9ece2','#e6ece0','#e3eee5','#e8eee5','#e7ede2','#e7eee4','#e0ebe2','#dbe8de','#dceadf','#e9efe7'], active:['#094c47','#d7eacb'], diagram:[] },
  '26120302': { page:['#101d21','#122225'], surface:['#172a2e','#14282c','#1c3033','#223a3c','#213b3e'], control:['#23383b','#253c3e','#263a37'], active:['#c7efe0','#a6dfc8','#c6eadc','#c5e9dc','#28604e'], diagram:['#102124','#112225','#112327','#101f21','#0d191b'] },
  '26120901': { page:['#f8f7f1'], surface:['#e9eee8','#fbfaf6','#e8efe9','#edf2eb','#f4f7ef','#e8ebe4'], control:['#fffefa'], active:[], diagram:[] },
};
const hexPattern = /#[0-9a-f]{6}(?:[0-9a-f]{2})?\b|#[0-9a-f]{3}\b/gi;
function rgb(hex) {
  let h=hex.slice(1);
  if(h.length===3)h=[...h].map(c=>c+c).join('');
  return [0,2,4].map(i=>parseInt(h.slice(i,i+2),16));
}
function lightness([r,g,b]) {return .2126*r+.7152*g+.0722*b;}
function readable(hex, min=155) {
  if(hex.length===9)return hex;
  const c=rgb(hex), l=lightness(c);
  if(l>=min)return hex;
  // Lift dark colors while retaining some of their original lightness order.
  // In particular, #777 and #707070 must not collapse to the same gray.
  const target=l+(min-l)*.75;
  const f=(target-l)/(255-l);
  return '#'+c.map(x=>Math.round(x+(255-x)*f).toString(16).padStart(2,'0')).join('');
}
const varMap={
  '26112101':{'--paper':'var(--ui-bg)','--ink':'var(--ui-text)','--soft':'var(--ui-muted)','--line':'var(--ui-border-2)','--accent':'#89d6c1','--blue':'#a5d8ff','--warm':'#efb18f'},
  '26112201':{'--muted':'var(--ui-muted)','--border':'var(--ui-border-2)','--paper':'var(--ui-model-bg)'},
  '26120301':{'--paper':'var(--ui-bg)','--canvas':'var(--ui-model-bg)','--ink':'var(--ui-text)','--teal':'#89d6c1','--rust':'#efb18f','--rule':'var(--ui-border-2)','--sub':'var(--ui-muted)'},
  '26120302':{'--bg':'var(--ui-bg)','--panel':'var(--ui-control-surface)','--fg':'var(--ui-text)','--muted':'var(--ui-muted)','--rule':'var(--ui-border-2)','--mint':'#a6dfc8'},
};
function cssTheme(css,id) {
  const p=palettes[id], vars=varMap[id]||{};
  // Only style declarations: preserve dimensions, view transforms and semantic swatches.
  return css.replace(/(^|[;{])\s*([\w-]+)\s*:\s*([^;{}]+)/g,(whole,lead,key,value)=>{
    if(vars[key])return lead+key+':'+vars[key];
    if(key==='color-scheme')return lead+key+':dark';
    if(key==='background'||key==='background-color') {
      if(id==='26120301'&&value.includes('radial-gradient(ellipse at 30% 15%'))return lead+key+':var(--ui-model-bg)';
      return lead+key+':'+value.replace(hexPattern,h=>{
        const k=h.toLowerCase();
        // Keep the purple/amber/slate distinction in finance's status chips.
        if(id==='26120901'&&['#ece0f2','#f6eedb','#e8ebee'].includes(k))
          return 'color-mix(in srgb, var(--ui-bg), '+h+' 16%)';
        if(p.diagram?.includes(k))return 'var(--ui-model-bg)';
        if(p.page?.includes(k))return 'var(--ui-bg)';
        if(p.control?.includes(k))return 'var(--ui-control-surface)';
        if(p.active?.includes(k))return 'var(--ui-accent-soft)';
        if(p.surface?.includes(k))return 'var(--ui-surface-2)';
        return h;
      });
    }
    if(key==='color'||key==='fill'||key==='stroke')return lead+key+':'+value.replace(hexPattern,h=>readable(h));
    if(key.startsWith('border')||key==='outline'||key==='outline-color')return lead+key+':'+value.replace(hexPattern,h=>readable(h,105));
    return whole;
  });
}

function replaceRequired(s,old,next) {
  if(!s.includes(old))throw new Error('Reader palette source changed: '+old);
  return s.replaceAll(old,next);
}
const financePaint = `function colorOnPaper(hex,factor=.55) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex || INK;
    const paperInk = [31,49,53];
    const rgb = paperInk.map((near,index) => {
      const far = parseInt(hex.slice(index*2+1,index*2+3),16);
      return Math.round(near+(far-near)*factor);
    });
    return 'rgb('+rgb.join(',')+')';
  }`;
const financeBlackPaint = `function colorOnPaper(hex,factor=.55) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex || INK;
    const rgb=[0,2,4].map(i=>parseInt(hex.slice(i+1,i+3),16));
    const l=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
    const lift=Math.max(0,(158-l)/(255-l||1));
    return 'rgb('+rgb.map(c=>Math.round(172+(c+(255-c)*lift-172)*factor)).join(',')+')';
  }`;
const drawColors={
  '26112101':new Set([
    '#30688e','#176d56','#a14d29','#fcfbf7','#17332e','#648179','#805592','#167663',
    '#955f19','#75448b','#566a7f','#9a5d28','#67508b','#8c4814','#086f68','#63418d',
    '#324e53','#49645c','#695283','#777','#ae612e','#34806c','#805995','#26755b',
    '#456b8d','#4e64a1','#31865c','#a85043','#617568','#536a5e','#707070','#bccbc3',
    '#7e9286','#705488','#546252','#7d8582','#9a533d','#657b70','#55726a','#9cafa7','#627a70',
  ]),
  '26120301':new Set([
    '#99552d','#e6b775','#16655c','#a4d9c8','#46677b','#a9c5d4','#73566e','#d4b7cf',
    '#4d694e','#b9c9aa','#53655b','#263d37','#647774','#708792','#75846c','#92532b',
    '#9f4f44','#84667e','#586c47','#658778','#97492d','#195d52','#21655a','#74887a',
    '#a34e2d','#a04e32','#236b5d','#365c89','#317855','#a04536',
  ]),
};
function scriptsTheme(s,id) {
  if(id==='26111901')return s.replaceAll('#17232c','#000000');
  if(id==='26112201')return s.replaceAll('#102521','#000000');
  if(id==='26120302')return s.replaceAll('#102124','#000000').replaceAll('#112225','#000000');
  if(drawColors[id])return s.replace(/(["'])(#[0-9a-f]{6}|#[0-9a-f]{3})(?=["'])/gi,(whole,quote,h)=>{
    if(!drawColors[id].has(h.toLowerCase()))return whole;
    return quote+(id==='26112101'&&h.toLowerCase()==='#fcfbf7'?'#000000':readable(h,150));
  });
  if(id==='26120901') {
    if(s.includes('function colorOnPaper(')) {
      s=replaceRequired(s,financePaint,financeBlackPaint);
      s=replaceRequired(s,"const PAPER = '#f8f7f1', INK = '#19333c', ACCENT = '#0c695a';","const PAPER = '#000000', INK = '#e6edf3', ACCENT = '#89d6c1';");
      s=replaceRequired(s,"const AXIS_COLORS = ['#335a9a','#1e735c','#aa493d'];","const AXIS_COLORS = ['#98b9f2','#89d6aa','#f1a79a'];");
    }
    return s;
  }
  return s;
}
function themeLegend(html,id) {
  const start=html.indexOf('<dialog id="atlas-common-legend-dialog"');
  if(start<0)return html;
  const end=html.indexOf('</dialog>',start);
  if(end<0)throw new Error('Incomplete legend');
  const styled=html.slice(start,end).replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi,svg=>
    svg.replace(/style="background:#[0-9a-f]{6}"/i,'style="background:#000000"')
       .replace(/(fill|stroke)="(#[0-9a-f]{6})"/gi,(_m,attr,value)=>{
         let hex=value.toLowerCase();
         if(palettes[id].diagram?.includes(hex)||(id==='26120301'&&hex==='#fcfbf6'))hex='#000000';
         else if(id==='26112101'||id==='26120301')hex=readable(hex,150);
         return attr+'="'+hex+'"';
       }));
  return html.slice(0,start)+styled+html.slice(end);
}
const chrome = `
:root{color-scheme:dark;color:var(--ui-text);background:var(--ui-bg)}
body{background:var(--ui-bg);color:var(--ui-text)}
a{color:var(--ui-link)}a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible,svg:focus-visible,canvas:focus-visible{outline-color:var(--ui-focus)!important}
button,select,input:not([type=range]):not([type=checkbox]):not([type=radio]){background-color:var(--ui-control-surface);border-color:var(--ui-control-border);color:var(--ui-text)}
button:not(:disabled):hover,select:hover{border-color:var(--ui-focus)}
button[aria-pressed=true],button[aria-current=step],button[aria-current=true],button.primary,label:has(input:checked){background:var(--ui-accent-soft)!important;color:var(--ui-text)!important;border-color:var(--ui-focus)!important}
button[aria-pressed=true]::after{color:var(--ui-text)}
dialog{background:var(--ui-control-surface);color:var(--ui-text);border-color:var(--ui-control-border)}
dialog::backdrop{background:rgba(0,0,0,.65)}
#atlas-common-legend-dialog,#atlas-common-legend-dialog .atlas-legend-head{background:var(--ui-control-surface)!important;color:var(--ui-text)}
#atlas-common-legend-dialog .atlas-legend-samples svg{background:var(--ui-model-bg)!important}
#atlas-common-legend,#atlas-common-legend-dialog button{background:var(--ui-control-surface)!important;color:var(--ui-text)!important;border-color:var(--ui-control-border)!important}
`;
const stages={
  '26111901':'#scene,#scene canvas',
  '26112101':'.plot,.plot canvas',
  '26112201':'.chart,#atlas-scene,#atlas-scene svg,#unified-scene,#unified-scene svg',
  '26120301':'.stage,#map',
  '26120302':'.stage,.stage #plot,.trial-canvas37,#trial37-svg,svg#plot',
  '26120901':'#plot-area canvas,canvas#plot',
};
export function withReaderTheme(html,id,tokens) {
  if(!palettes[id])throw new Error('Unknown reader '+id);
  // Match script elements first, so nested document strings and model JSON never
  // get treated as outer CSS. Company-law's embedded HTML is handled explicitly.
  const result=themeLegend(html,id).replace(/<script\b([^>]*)>([\s\S]*?)<\/script>|<style\b([^>]*)>([\s\S]*?)<\/style>/gi,(whole,attrs,body,styleAttrs,css)=>{
    if(css!==undefined)return '<style'+styleAttrs+'>'+cssTheme(css,id)+'</style>';
    if(/type=["']application\/json["']/i.test(attrs)){
      if(id==='26120302'&&/\bid=["']detailed-html["']/.test(attrs)){
        return '<script'+attrs+'>'+JSON.stringify(withReaderTheme(JSON.parse(body),id,tokens)).replace(/</g,'\\u003c')+'</script>';
      }
      if(id==='26120302'&&/\bid=["']map["']/.test(attrs)){
        const data=JSON.parse(body);
        if(typeof data.localHTML==='string'){
          data.localHTML=withReaderTheme(data.localHTML,id,tokens);
          return '<script'+attrs+'>'+JSON.stringify(data).replace(/</g,'\\u003c')+'</script>';
        }
      }
      return whole;
    }
    return '<script'+attrs+'>'+scriptsTheme(body,id)+'</script>';
  }).replace(/(<meta\b[^>]*name=["']color-scheme["'][^>]*content=["'])light(["'])/gi,'$1dark$2');
  const layer='<style data-reader-theme="1.9.0">'+tokens+'\n'+chrome+'\n'+stages[id]+'{background:var(--ui-model-bg)!important}\n</style>';
  // The finance reader is an HTML document with an implicit head.
  if(/<\/head>/i.test(result))return result.replace(/<\/head>/i,layer+'</head>');
  if(/<body\b/i.test(result))return result.replace(/<body\b/i,layer+'<body');
  if(/<main\b/i.test(result))return result.replace(/<main\b/i,layer+'<main');
  throw new Error('Reader document head missing: '+id);
}
