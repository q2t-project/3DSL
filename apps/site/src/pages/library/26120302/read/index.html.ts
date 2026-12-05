import originalAtlas from "../../../../works/company-law/atlas.html?raw";
import readingRuntime from "../../../../works/company-law/reading-runtime.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

// Keep the archived download and the hosted reader on the same model and markup.
const runtimeStart = '<script>\n"use strict";';
const runtimeOffset = originalAtlas.indexOf(runtimeStart);
const runtimeEnd = originalAtlas.lastIndexOf("</body></html>");
if (runtimeOffset < 0 || runtimeOffset !== originalAtlas.lastIndexOf(runtimeStart) || runtimeEnd <= runtimeOffset) {
  throw new Error("Company-law reader runtime boundary changed");
}
const atlas = originalAtlas.slice(0, runtimeOffset) + readingRuntime + originalAtlas.slice(runtimeEnd);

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
const detail = replaceOnce(originalDetail, originalDetail.slice(first, last + end.length),
  `parentBtn33.hidden=false;
parentBtn33.onclick=()=>{
 const route=routes33[activePath||active]||'focus_framework';
 parent.postMessage({kind:'company-law-return',route},'*')`);
const withDetail = atlas.replace(detailElement, () =>
  match[1] + JSON.stringify(detail).replace(/</g, "\\u003c") + match[3]);

const original = 'f.onload=()=>{const w=f.contentWindow;if(!w?.wholeDiagnostics)return;if(pathId){if(pathId.startsWith("local/"))w.wholeDiagnostics.openLocal(pathId.slice(6));else w.wholeDiagnostics.followPath(pathId);return}if(anchor)w.wholeDiagnostics.show(anchor);if(article)w.wholeDiagnostics.openArticle(article)};f.srcdoc=read("detailed-html")';
const embedded = `const actions=pathId?[pathId.startsWith("local/")?["openLocal",pathId.slice(6)]:["followPath",pathId]]:[...(anchor?[["show",anchor]]:[]),...(article?[["openArticle",article]]:[])];
 const args=JSON.stringify(actions).replace(/</g,"\\\\u003c");
 f.srcdoc=read("detailed-html")+"<script>for(const [method,value] of "+args+")window.wholeDiagnostics[method](value);<\\/script>"`;
const listener = `window.addEventListener("message",event=>{
 const activeFrame=document.querySelector("#frame-slot iframe");
 if(!activeFrame || event.source!==activeFrame.contentWindow || event.data?.kind!=="company-law-return")return;
 const route=event.data.route;
 if(!Array.from(document.querySelector("#route").options).some(option=>option.value===route))return;
 closeDetailed();setRoute(route);document.querySelector("#plot").scrollIntoView({block:"center"});
});
`;
const html = replaceOnce(replaceOnce(withDetail, original, embedded), "let detailCaller=null;", listener + "let detailCaller=null;");
export const GET = () => new Response(withReaderState(withReaderLegend(html, "26120302"), "26120302", atlas), { headers: { "Content-Type": "text/html; charset=utf-8" } });
