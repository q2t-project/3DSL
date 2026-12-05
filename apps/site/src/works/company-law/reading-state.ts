import practice from "./reading-practice.js?raw";
import adapter from "./reading-adapter.js?raw";

// Apply the hosted reader's camera hooks to the same source used for downloads.
// Fail the build when a source edit changes one of the integration points.
export function withCompanyReadingState(source: string) {
  function edit(original: string, replacement: string, expected = 1) {
    const parts = source.split(original);
    if (parts.length !== expected + 1) throw new Error("Company-law reading hook changed: " + original);
    source = parts.join(replacement);
  }
  edit("let drawing37=null;", "let drawing37=null,lastNormalReaderSize37=[0,0],lastNormalReaderScale37=0;\nconst rememberReaderPose37=()=>window.companyReadingPose37?.remember({...camera})||{...camera};\nconst resumeReaderPose37=pose=>window.companyReadingPose37?.resume(pose)||{...pose};");
  edit("camera:{...camera}", "camera:rememberReaderPose37()", 8);
  edit("snapshot:()=>({routeId,selection,bare,boundary,camera:rememberReaderPose37()})", "snapshot:()=>({routeId,selection,bare,boundary,camera:{...camera}})");
  edit("view:{...camera}", "view:rememberReaderPose37()");
  edit("camera={...entry.camera}", "camera=resumeReaderPose37(entry.camera)");
  edit("camera={...back.view}", "camera=resumeReaderPose37(back.view)");
  edit("camera={...run.saved.camera}", "camera=resumeReaderPose37(run.saved.camera)");
  edit("camera={...origin.camera}", "camera=resumeReaderPose37(origin.camera)");
  edit("syncOrigin33(overview);\n summary();draw();", "syncOrigin33(overview);\n summary();if(overview&&overviewOrigin33)camera=resumeReaderPose37(overviewOrigin33.camera);draw();");
  edit(" const w=graph.clientWidth||360,h=graph.clientHeight||370;graph.setAttribute", " if(!drawing37&&graph.clientWidth&&graph.clientHeight)lastNormalReaderSize37=[graph.clientWidth,graph.clientHeight];\n const w=graph.clientWidth||360,h=graph.clientHeight||370;graph.setAttribute");
  edit("const center=bounds.map(([min,max])=>(min+max)/2);", "if(!drawing37&&graph.clientWidth&&graph.clientHeight)lastNormalReaderScale37=scale;\n const center=bounds.map(([min,max])=>(min+max)/2);");
  edit("layers[3].append(axis);\n}", "layers[3].append(axis);\n return scale;\n}");
  edit("try{draw();}finally{drawing37=null;}", "try{return draw();}finally{drawing37=null;}");
  edit("fit=[],key=\"\";", "fit=[],key=\"\",baseScale=0;");
  edit("  renderTrial37({svg:surface,", "  baseScale=renderTrial37({svg:surface,");
  edit("camera:{...pose},fit:[...fit]}", "camera:{...pose},fit:[...fit],size:[surface.clientWidth,surface.clientHeight],baseScale}");
  edit("pose={...saved.camera};paint();", "pose={...saved.camera};paint();\n  if(saved.baseScale>0&&baseScale>0&&baseScale!==saved.baseScale){\n   const ratio=baseScale/saved.baseScale;\n   pose.panX*=ratio;pose.panY*=ratio;paint();\n  }");
  edit("})();\n</script></body></html>", practice + "})();\n</script><script>\n" + adapter + "</script></body></html>");
  return source;
}
