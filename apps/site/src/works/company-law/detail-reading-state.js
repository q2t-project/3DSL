// Runs in the hosted detail document, after its authored reader has initialized.
const detailReadingState = (() => {
  const fail = () => { throw new Error("条文と制度の読解状態を読み込めません。"); };
  const disclosures = [...document.querySelectorAll("main details")];
  const validPath = id => typeof id === "string" && (id === "" || pathways.some(path => path.id === id));
  const validOption = (id, value) => typeof value === "string" &&
    [...byId(id).options].some(option => option.value === value);
  const validScroll = value => Number.isFinite(value) && Math.abs(value) <= 1e6;
  let localSession = null;

  const localScript = `
    const caseDisclosures = [...document.querySelectorAll("main details")];
    // The empty choice leaves the previously displayed source in place.
    let displayedStatute = byId("statute").value;
    const showStatute = selectedSource33;
    selectedSource33 = key => { showStatute(key); displayedStatute = key; };
    const showCase = route;
    route = key => {
      if (Object.hasOwn(routes, key)) displayedStatute = "";
      showCase(key);
    };
    serveCompanyReadingFrame(readingFrameToken, {
      capture() {
        return {route: active, statute: byId("statute").value, displayedStatute,
          open: caseDisclosures.map(disclosure => disclosure.open), scroll: scrollY};
      },
      restore(state) {
        const validRoute = typeof state?.route === "string" && Object.hasOwn(routes, state.route);
        const validStatute = id => id === "" ||
          cfg.statutes.some(([, key, caseRoute]) => key === id && caseRoute === state.route);
        if (!validRoute || !validStatute(state.statute) || !validStatute(state.displayedStatute) ||
          (state.statute && state.statute !== state.displayedStatute) || !Array.isArray(state.open) ||
          state.open.length !== caseDisclosures.length || !state.open.every(value => typeof value === "boolean") ||
          !Number.isFinite(state.scroll) || Math.abs(state.scroll) > 1e6) {
          throw new Error("設例の読解状態を読み込めません。");
        }
        route(state.route);
        byId("statute").value = state.statute;
        if (state.displayedStatute) selectedSource33(state.displayedStatute);
        caseDisclosures.forEach((disclosure, index) => disclosure.open = state.open[index]);
        scrollTo(0, state.scroll);
        return true;
      }
    });
  `;

  function detachLocal() {
    localSession?.connection.close();
    localSession = null;
  }

  function attachLocal(frame, html) {
    detachLocal();
    const connection = connectCompanyReadingFrame(frame, localScript);
    localSession = {connection, path: activePath};
    return connection.append(html);
  }

  function capture() {
    const state = {
      group: active,
      path: activePath,
      selection: selected,
      statute: byId("statute").value,
      coverage: byId("coverage-unit").value,
      query: byId("article-query").value,
      article: byId("article-results").value,
      open: disclosures.map(disclosure => disclosure.open),
      scroll: scrollY,
      local: null,
    };
    if (byId("local-panel").hidden) return state;
    const current = localSession;
    if (!current) throw new Error("設例の表示が整ってから保存してください。");
    return Promise.resolve(current.connection.capture()).then(local => {
      if (localSession !== current) throw new Error("設例の表示が切り替わりました。");
      return { ...state, local: {path: current.path, state: local} };
    });
  }

  function validate(state) {
    if (!state || typeof state.group !== "string" ||
        (state.group !== "all" && !Object.hasOwn(groups, state.group)) ||
        !validPath(state.path) || (state.path && state.group !== "all") ||
        (state.selection !== "" && !allIds.has(state.selection)) ||
        !validOption("statute", state.statute) || !validOption("coverage-unit", state.coverage) ||
        typeof state.query !== "string" || state.query.length > 500000 ||
        typeof state.article !== "string" ||
        (state.article && !allArticles.some(article => String(article.number) === state.article)) ||
        !Array.isArray(state.open) || state.open.length !== disclosures.length ||
        !state.open.every(value => typeof value === "boolean") || !validScroll(state.scroll)) fail();
    if (state.local !== null) {
      const local = state.local?.state;
      if (!validPath(state.local?.path) || typeof local?.route !== "string" ||
          !/^[a-z0-9_]{1,64}$/i.test(local.route) || typeof local.statute !== "string" ||
          typeof local.displayedStatute !== "string" ||
          !Array.isArray(local.open) || !local.open.every(value => typeof value === "boolean") ||
          !validScroll(local.scroll)) fail();
    }
  }

  function restoreArticle(query, number) {
    const results = byId("article-results");
    findArticles(query);
    if (number && !validOption("article-results", number)) {
      // The native article link can add a selected result beyond the first 30.
      openArticle(number);
      const option = results.selectedOptions[0];
      findArticles(query);
      results.add(option);
    }
    byId("article-query").value = query;
    results.value = number;
    showArticle(number);
  }

  async function restore(state) {
    validate(state);
    if (!byId("local-panel").hidden) closeLocal();
    if (state.path) {
      followPath(state.path);
      show(state.selection);
    } else {
      focus(state.group, state.selection);
    }
    byId("statute").value = state.statute;
    byId("coverage-unit").value = state.coverage;
    if (state.coverage) showCoverage(state.coverage);
    restoreArticle(state.query, state.article);
    disclosures.forEach((disclosure, index) => disclosure.open = state.open[index]);
    if (state.local) {
      // Open the authored case iframe first. Its own adapter checks the case
      // and statute against the case document before changing its controls.
      openLocal();
      const session = localSession;
      if (!session) fail();
      session.path = state.local.path;
      byId("local-title").textContent = pathways.find(path => path.id === session.path)?.title ?? "設例の表";
      if (await session.connection.restore(state.local.state) !== true || localSession !== session) fail();
    }
    scrollTo(0, state.scroll);
    return true;
  }

  return Object.freeze({capture, restore, attachLocal, detachLocal});
})();
