// Apply only to the hosted /read/ page. The downloadable atlas stays byte-for-byte original.
export function withReaderNavigation(atlas: string, id: string) {
  if (!/^\d{8}$/.test(id) || !atlas.includes("</head>") || !/<body\b[^>]*>/.test(atlas)) {
    throw new Error("Unexpected reader page: " + id);
  }

  // These two readers fill the viewport. Reserve a row instead of covering drawing controls.
  const layout = id === "26121101" ? `
    #reader-return ~ noscript .fallback{top:45px}
  ` : id === "26122003" ? `
    body:has(>#reader-return){grid-template-rows:auto auto minmax(0,1fr)}
  ` : id === "26122005" ? `
    @media(min-width:801px) and (min-height:561px){
      body:has(>#reader-return){display:grid;grid-template-rows:auto auto minmax(0,1fr);height:100dvh}
      body:has(>#reader-return)>main{height:auto;min-height:0}
    }
  ` : "";
  const style = `<style>
    #reader-return{display:flex;flex:none;align-items:center;justify-content:space-between;gap:8px;
      padding:0 12px;background:#0b0f14;border-bottom:1px solid #33414b;font:500 14px/1.4 var(--font-ui,system-ui)}
    #reader-return a{display:flex;align-items:center;min-height:44px;padding:0 4px;color:#a5d8ff;text-decoration:underline;text-underline-offset:3px}
    #reader-return a:focus-visible{outline:2px solid #fff;outline-offset:-2px}
    ${layout}
  </style>`;
  const navigation = `<div id="reader-return" role="navigation" aria-label="作品の案内">
    <a href="/library/${id}/">作品の図と解説</a>
    <a href="/library/">作品一覧</a>
  </div>
  <script>
  (() => {
    const nav = document.getElementById("reader-return");
    if (window !== window.top) {
      nav.remove();
      return;
    }
    const filters = new URLSearchParams(new URLSearchParams(location.search).get("list") || "");
    const [work, list] = nav.querySelectorAll("a");
    const query = new URLSearchParams();
    for (const key of ["q", "sort", "page", "scroll"]) {
      if (filters.has(key)) query.set(key, filters.get(key));
    }
    if (filters.get("index") === "1") query.set("index", "1");
    if (query.toString()) {
      work.search = new URLSearchParams({list:query.toString()}).toString();
      list.search = query.toString();
    }
    ${id === "26122005" ? `
    // Industry replaces the body's children when switching between industry and manufacturing.
    new MutationObserver(() => {
      if (!nav.isConnected) document.body.prepend(nav);
    }).observe(document.body, {childList:true});
    ` : ""}
  })();
  </script>`;
  return atlas.replace("</head>", () => style + "</head>")
    .replace(/<body\b[^>]*>/, body => body + navigation);
}
