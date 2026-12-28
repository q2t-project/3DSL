import { withBlackReader } from "../../../../lib/blackReader";
import originalAtlas from "../../../../works/company-law/atlas.html?raw";
import frameBridge from "../../../../works/company-law/reading-frame.js?raw";
import detailAdapter from "../../../../works/company-law/detail-reading-state.js?raw";
import { withCompanyReadingState } from "../../../../works/company-law/reading-state";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

const atlas = withCompanyReadingState(originalAtlas);

// In the embedded reader the outer and inner frames have separate opaque origins.
// Initialize the detail view inside its own document and handle navigation in the parent.
function replaceOnce(html: string, original: string, replacement: string) {
  if (html.split(original).length !== 2) throw new Error("Company-law reader entry changed");
  return html.replace(original, () => replacement);
}

const detailElement = /(<script id="detailed-html" type="application\/json">)([^<]*)(<\/script>)/;
const match = atlas.match(detailElement);
if (!match) throw new Error("Company-law detail document is missing");
const originalDetail = JSON.parse(match[2]);
const start = "parentBtn33.hidden=!(parent!==window&&parent.structureDiagnostics);";
const end = "w.document.getElementById('plot').scrollIntoView({block:'center'})";
const first = originalDetail.indexOf(start), last = originalDetail.indexOf(end, first);
if (first < 0 || last < 0) throw new Error("Company-law detail navigation changed");
let detail = replaceOnce(originalDetail, originalDetail.slice(first, last + end.length),
  `parentBtn33.hidden=false;
parentBtn33.onclick=()=>{
 const route=routes33[activePath||active]||'focus_framework';
 window.returnCompanyDetail(route)`);
detail = replaceOnce(detail, 'function closeLocal(){', 'function closeLocal(){window.companyDetailReadingState.detachLocal();');
const localBoot = "f.srcdoc=cfg.localHTML.replace(/<\\/html>/i,boot+'</html>');";
detail = replaceOnce(detail, localBoot,
  "f.srcdoc=window.companyDetailReadingState.attachLocal(f,cfg.localHTML.replace(/<\\/html>/i,boot+'</html>'));");
const detailStart = "<script>\n'use strict';";
detail = replaceOnce(detail, detailStart, "<script>\n" + frameBridge + "\n</script>" + detailStart);
const withDetail = atlas.replace(detailElement, () =>
  match[1] + JSON.stringify(detail).replace(/</g, "\\u003c") + match[3]);

const original = 'f.onload=()=>{const w=f.contentWindow;if(!w?.wholeDiagnostics)return;if(pathId){if(pathId.startsWith("local/"))w.wholeDiagnostics.openLocal(pathId.slice(6));else w.wholeDiagnostics.followPath(pathId);return}if(anchor)w.wholeDiagnostics.show(anchor);if(article)w.wholeDiagnostics.openArticle(article)};f.srcdoc=read("detailed-html")';
const embedded = `const actions=pathId?[pathId.startsWith("local/")?["openLocal",pathId.slice(6)]:["followPath",pathId]]:[...(anchor?[["show",anchor]]:[]),...(article?[["openArticle",article]]:[])];
 const args=JSON.stringify(actions).replace(/</g,"\\\\u003c");
 companyDetailConnection?.close();
 const setup=${JSON.stringify(detailAdapter)}+"\\nwindow.companyDetailReadingState=detailReadingState;for(const [method,value] of "+args+
   ")window.wholeDiagnostics[method](value);window.returnCompanyDetail=serveCompanyReadingFrame(readingFrameToken,detailReadingState);";
 companyDetailConnection=connectCompanyReadingFrame(f,setup,{
   timeout:5500,
   onReturn(route){
     if(!Array.from(document.querySelector("#route").options).some(option=>option.value===route))return;
     closeDetailed();setRoute(route);document.querySelector("#plot").scrollIntoView({block:"center"});
   },
 });
 f.srcdoc=companyDetailConnection.append(read("detailed-html"))`;
let html = replaceOnce(withDetail, original, embedded);
html = replaceOnce(html, "let detailCaller=null;", frameBridge + "\nlet companyDetailConnection=null;\nlet detailCaller=null;");
html = replaceOnce(html, "function openDetailed(article,pathId){", "function openDetailed(article,pathId,moveFocus=true){");
html = replaceOnce(html, '$("detailed").hidden=false;$("back").focus();', '$("detailed").hidden=false;if(moveFocus)$("back").focus();');
html = replaceOnce(html, 'function closeDetailed(){ $("frame-slot").replaceChildren();$("detailed").hidden=true;(',
  'function closeDetailed(moveFocus=true){companyDetailConnection?.close();companyDetailConnection=null;$("frame-slot").replaceChildren();$("detailed").hidden=true;if(moveFocus)(');

// The prior release stored the same main-reader fields and had no detail state.
const previousMainReader = "8c0a9cd765255ee7e313216a8c2fac7a2c5352bdcc1ea302ed1f10a8a4f8f4a2";
// Editing the public model annotations does not change the saved reading state.
const readerBeforeMemoReview = "679615fd310e198ba400817e69795d02258e1344951d8619679f3672e4eeb2a4";
const readerBeforeArticleCorrection = "95146875ca6983ef95d151d39dfb16428e80deb3f4d62929f70735a711ba4d59";
const companyReader = (source: string, compatible: string[]) =>
  withBlackReader(withReaderState(withReaderLegend(source, "26120302"), "26120302", source, compatible), "26120302");
const reader = companyReader(html,
  [previousMainReader, readerBeforeMemoReview, readerBeforeArticleCorrection]);
// The notice describes the hosted bookmark; keep it outside the reader revision fingerprint.
const readerWithMemoNotice = replaceOnce(reader,
  '<label>探索メモ（任意）<textarea id="find37-note" rows="2" placeholder="どの場面で迷った？"></textarea></label>',
  '<label>探索メモ（任意）<textarea id="find37-note" rows="2" placeholder="どの場面で迷った？" aria-describedby="find37-privacy"></textarea></label>'
    + '<p id="find37-privacy">作品ページの「今の読解状態を保存」を押すと、このメモもこのブラウザーに残る。共用端末では利用後に「保存を削除」を押して、ページを閉じよう。</p>');
export const GET = () => new Response(readerWithMemoNotice, { headers: { "Content-Type": "text/html; charset=utf-8" } });
