import assert from 'node:assert/strict';

import { waitFor } from './site-browser.mjs';

export async function checkAtlasControls({ page, width, go, click }) {
  const readCause = () => page.evaluate(`(() => {
    if (typeof project!=='function' || !document.querySelector('canvas')?.width) return null;
    return {
      point:project(byId.get('out').xyz).slice(0,2), angle:[az,el], zoom:mag, height:H,
      selected, route:routeIndex, step:stepIndex,
      title:document.querySelector('#pTitle').textContent,
    };
  })()`);
  const readChemical = () => page.evaluate(`(() => {
    if (typeof state==='undefined' || !document.querySelector('#plot')?.width) return null;
    return {
      angle:[state.theta,state.elev], view:{center:state.center,pan:state.pan,factor:state.factor},
      selected:state.sel, reading:state.read, topic:state.topic,
      comparison:state.separation ? separation.topic : null, frame:state.frame,
    };
  })()`);
  const chemicalLandmarks = keys => page.evaluate(`(() => {
    const frame=cv.parentElement;
    const left=frame.scrollLeft, right=left+frame.clientWidth;
    const points=${JSON.stringify(keys)}.map(key=>{
      const [x,y]=project(T[key].xyz);
      const shown=graph.ids.has(key)||graph.background?.ids.includes(key);
      return {key,x,y,shown:!!shown,inside:x>=left+2&&x<=right-2&&y>=2&&y<=H-2};
    });
    const [a,b]=points;
    return {points,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  })()`);
  async function rotate(selector, read, initial) {
    assert(await page.evaluate(`(() => {
      const canvas=document.querySelector(${JSON.stringify(selector)});
      canvas.focus({preventScroll:true});
      return document.activeElement===canvas;
    })()`));
    const key = { key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39 };
    await page.cmd('Input.dispatchKeyEvent', { type:'keyDown',...key });
    await page.cmd('Input.dispatchKeyEvent', { type:'keyUp',...key });
    return waitFor(async () => {
      const current = await read();
      return current && current.angle[0] !== initial.angle[0] && current;
    }, 'atlas rotates at ' + width + 'px', 5000);
  }
  async function choose(selector, value) {
    const found = await page.evaluate(`(() => {
      const select=document.querySelector(${JSON.stringify(selector)});
      select.value=${JSON.stringify(value)};
      if (select.value!==${JSON.stringify(value)}) return false;
      select.dispatchEvent(new Event('change',{bubbles:true}));
      return true;
    })()`);
    assert(found, selector + ' offers ' + value);
  }
  async function activate(selector, read, condition) {
    await click(page, selector);
    return waitFor(async () => {
      const current = await read();
      return current && condition(current) && current;
    }, selector + ' updates the atlas at ' + width + 'px', 5000);
  }
  function samePosition(actual, previous, label) {
    assert(actual.point.every((coordinate, i) => Math.abs(coordinate - previous.point[i]) < .01),
      label + ' keeps the common point in place at ' + width + 'px');
  }

  await go(page, '/library/26111901/read/');
  const causeHome = await waitFor(readCause, 'causal atlas drawn');
  const rotatedCause = await rotate('canvas', readCause, causeHome);
  const zoomed = await activate('#plus', readCause, current => current.zoom > rotatedCause.zoom);
  let clearedRoute = zoomed;
  for (let pass = 1; pass <= 2; pass++) {
    const route = await activate('#entry button:first-child', readCause, current => current.route === 0);
    assert.equal(route.zoom, zoomed.zoom);
    assert.deepEqual(route.angle, rotatedCause.angle);
    samePosition(route, zoomed, 'choosing the first cause route, pass ' + pass);
    const step = await activate('#nextStep', readCause, current => current.route === 0 && current.step === 1);
    assert.notEqual(step.title, route.title);
    assert.equal(step.zoom, route.zoom);
    samePosition(step, zoomed, 'following a route step, pass ' + pass);
    await choose('#list', 'common');
    await page.evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))');
    const pointInStep = await readCause();
    assert.equal(pointInStep.selected, 'common');
    assert.equal(pointInStep.route, 0);
    assert.equal(pointInStep.step, 1);
    if (width === 360) assert(pointInStep.height < step.height, 'the selected detail grows the mobile panel');
    samePosition(pointInStep, zoomed, 'choosing a point in the route, pass ' + pass);
    clearedRoute = await activate('#clear-selection', readCause, current => current.route === -1);
    assert.equal(clearedRoute.selected, null);
    assert.equal(clearedRoute.zoom, zoomed.zoom);
    samePosition(clearedRoute, zoomed, 'clearing a cause route and point, pass ' + pass);
  }
  await choose('#list', 'out');
  const selectedCause = await readCause();
  assert.equal(selectedCause.selected, 'out');
  samePosition(selectedCause, clearedRoute, 'choosing a cause point');
  const focusedCause = await activate('#focus-selection', readCause, current => current.zoom !== selectedCause.zoom);
  assert.equal(focusedCause.selected, 'out');
  assert.deepEqual(focusedCause.angle, selectedCause.angle);
  const wholeCause = await activate('#fit-scene', readCause, current => current.zoom === 1);
  assert.equal(wholeCause.selected, 'out');
  assert.deepEqual(wholeCause.angle, focusedCause.angle);
  const resetCause = await activate('#home', readCause, current => !current.selected && current.route === -1);
  assert.equal(resetCause.zoom, causeHome.zoom);
  assert.deepEqual(resetCause.angle, causeHome.angle);
  samePosition(resetCause, causeHome, 'restoring the initial causal view');

  await go(page, '/library/26112101/read/');
  const chemicalHome = await waitFor(readChemical, 'chemical engineering atlas drawn');
  const selectedGroup = await activate('#operationEntries [data-key="system/sep"]', readChemical,
    current => current.selected === 'system/sep');
  assert.deepEqual(selectedGroup.view, chemicalHome.view);
  const comparisonControls = () => page.evaluate(`(() => {
    const whole=document.querySelector('#fit-scene');
    return {focus:!document.querySelector('#focus').disabled,
      whole:!whole.disabled && whole.getClientRects().length>0};
  })()`);
  const comparison = await activate('#openGroupComparison', readChemical, current => current.comparison !== null);
  assert.equal(comparison.selected, null);
  assert.deepEqual(await comparisonControls(), {focus:false, whole:true},
    'entering the group comparison allows whole view without a selected operation');
  const rotatedComparison = await rotate('#plot', readChemical, comparison);
  const distillation = await activate('#compareDistillation', readChemical, current => current.selected === 'whole/distill');
  const absorption = await activate('#compareAbsorption', readChemical, current => current.selected === 'whole/abs');
  assert.equal(absorption.comparison, distillation.comparison);
  assert.deepEqual(absorption.view, distillation.view);
  assert.deepEqual(absorption.angle, rotatedComparison.angle);
  assert.deepEqual(await comparisonControls(), {focus:true, whole:true},
    'choosing an operation allows both selected focus and whole view');
  let zoomedComparison = absorption;
  for (let i = 0; i < 3; i++) {
    const previous = zoomedComparison;
    zoomedComparison = await activate('#minus', readChemical, current => current.view.factor < previous.view.factor);
    assert.equal(zoomedComparison.selected, 'whole/abs');
    assert.equal(zoomedComparison.comparison, absorption.comparison);
  }
  const focusedComparison = await activate('#focus', readChemical, current => current.view.factor > zoomedComparison.view.factor);
  assert.equal(focusedComparison.selected, 'whole/abs');
  assert.equal(focusedComparison.comparison, absorption.comparison);
  assert.deepEqual(focusedComparison.angle, absorption.angle);
  const comparedKeys = ['whole/abs', 'whole/distill'];
  const focusedPair = await chemicalLandmarks(comparedKeys);
  assert(focusedPair.points.every(point => point.shown), 'both operations remain drawn while one is selected');
  const wholeComparison = await activate('#fit-scene', readChemical,
    current => current.view.factor < focusedComparison.view.factor);
  assert.equal(wholeComparison.selected, 'whole/abs');
  assert.equal(wholeComparison.comparison, absorption.comparison);
  assert.deepEqual(wholeComparison.angle, focusedComparison.angle);
  const wholePair = await chemicalLandmarks(comparedKeys);
  assert(wholePair.points.every(point => point.shown && point.inside), 'the whole comparison contains both operations');
  assert(wholePair.distance < focusedPair.distance, 'whole comparison frames a wider scope than the selected operation');
  const clearedComparison = await activate('#clear', readChemical, current => !current.selected);
  assert.deepEqual(clearedComparison.view, wholeComparison.view);
  assert.equal(clearedComparison.comparison, wholeComparison.comparison);
  assert.deepEqual(await comparisonControls(), {focus:false, whole:true},
    'clearing the operation retains whole view and disables selected focus');
  const previousComparison = await activate('#back', readChemical, current => current.selected === 'whole/abs');
  assert.deepEqual(previousComparison.view, wholeComparison.view);
  await activate('#reset', readChemical, current => !current.comparison && current.topic === 'all');
  await click(page, 'details:has(#topic) > summary');
  await waitFor(() => page.evaluate('document.querySelector("#topic").closest("details").open'), 'chemical atlas topic menu');
  await choose('#topic', 'pressure');
  await choose('#pressure', '1');
  await choose('#rate', '1');
  const pressure = await readChemical();
  assert.equal(pressure.topic, 'pressure');
  assert.equal(pressure.frame, 4);
  const closePressure = await activate('#plus', readChemical, current => current.view.factor > pressure.view.factor);
  const wholePressure = await activate('#fit-scene', readChemical, current => current.view.factor !== closePressure.view.factor);
  assert.equal(wholePressure.topic, 'pressure');
  assert.equal(wholePressure.frame, 4);
  assert.deepEqual(wholePressure.angle, pressure.angle);
  const resetChemical = await activate('#reset', readChemical, current => current.topic === 'all' && current.frame === 0);
  assert.deepEqual(resetChemical, chemicalHome);

  const fieldIndex = await activate('#fieldEntry', readChemical, current => current.topic === 'discipline_fields');
  const selectedField = await activate('#selected [data-field="7"]', readChemical, current => current.selected === 'field/07');
  assert.deepEqual(selectedField.view, fieldIndex.view, 'selecting a chapter keeps the index view');
  assert.deepEqual(selectedField.angle, fieldIndex.angle);
  // A tall landmark can constrain the overview and selected fit to the same
  // scale. Start from an explicitly changed view, then check the actual points.
  const wideField = await activate('#minus', readChemical,
    current => current.view.factor < selectedField.view.factor);
  assert.equal(wideField.selected, selectedField.selected);
  assert.equal(wideField.topic, selectedField.topic);
  const closeField = await activate('#focus', readChemical,
    current => current.view.factor > wideField.view.factor);
  const fieldKeys = ['field/07', 'field/18'];
  const closeFieldMarks = await chemicalLandmarks(fieldKeys);
  assert(closeFieldMarks.points.every(point => point.shown), 'the index still draws both chapter locations');
  assert(closeFieldMarks.points[0].inside, 'the selected chapter is in the visible canvas');
  const allFields = await activate('#fit-scene', readChemical,
    current => JSON.stringify(current.view) !== JSON.stringify(closeField.view));
  assert.equal(allFields.topic, wideField.topic);
  assert.equal(allFields.selected, wideField.selected);
  assert.deepEqual(allFields.angle, closeField.angle);
  const allFieldMarks = await chemicalLandmarks(fieldKeys);
  assert(allFieldMarks.points.every(point => point.shown && point.inside), 'the whole index contains both chapter locations');
  assert(allFieldMarks.distance <= closeFieldMarks.distance + .01, 'whole index does not crop into the selected chapter');
  assert(allFieldMarks.points.some((point,i) => Math.hypot(point.x-closeFieldMarks.points[i].x,
    point.y-closeFieldMarks.points[i].y) > .01), 'whole index reframes the chapter locations');

  await go(page, '/library/26112201/read/');
  const readAcademic = () => page.evaluate(`(() => {
    const scene=window.unifiedAtlasScene;
    if (!scene?.getCamera().width) return null;
    const camera=scene.getCamera(), state=scene.getState();
    return {
      view:camera.view, yaw:camera.yaw, elevation:camera.elev, scale:camera.scale, pivot:camera.pivot,
      scope:{place:state.unifiedSpatial, line:state.unifiedOverview, history:state.unifiedHistoryGroups,
        endpoints:[state.unifiedFrom,state.unifiedTo], groups:state.unifiedScope, set:state.unifiedOverviewSet},
      fitLabel:document.querySelector('#unified-fit').textContent,
      wholeVisible:!document.querySelector('#unified-home').hidden,
    };
  })()`);
  const selectAcademicOption = async (selector, kind) => {
    const option = await page.evaluate(`[...document.querySelector(${JSON.stringify(selector)}).options]
      .map(option=>option.value).find(value=>value && (${JSON.stringify(kind)}==='life' ? value.startsWith('life:') :
        ${JSON.stringify(kind)}==='history' ? !value.startsWith('life:') : true))`);
    assert(option, selector + ' offers a ' + kind + ' option');
    await choose(selector, option);
  };
  async function fitAcademic(selector) {
    await page.evaluate('window.unifiedAtlasScene.zoomBy(2)');
    const before = await readAcademic();
    const after = await activate(selector, readAcademic, current => current.scale !== before.scale);
    assert.deepEqual(after.scope, before.scope);
    assert.equal(after.view, before.view);
    assert.deepEqual([after.yaw,after.elevation], [before.yaw,before.elevation]);
    return after;
  }
  const academicHome = await waitFor(readAcademic, 'academic reader drawn');
  assert.equal(academicHome.fitLabel, '全体を表示');
  assert.equal(academicHome.wholeVisible, false);
  await activate('#unified-top', readAcademic, current => current.view === 'plan');
  await selectAcademicOption('#unified-overview-relation', 'relation');
  const focusedRelation = await fitAcademic('#unified-fit');
  assert(focusedRelation.scope.line);
  assert.equal(focusedRelation.fitLabel, '選択に寄る');
  assert(focusedRelation.wholeVisible);
  const fullRelation = await fitAcademic('#unified-home');
  assert.deepEqual(fullRelation.scope, focusedRelation.scope);
  await selectAcademicOption('#unified-overview-view', 'history');
  const history = await fitAcademic('#unified-fit');
  assert(history.scope.history?.length);
  assert.equal(history.fitLabel, '全体を表示');
  await selectAcademicOption('#unified-overview-view', 'life');
  const life = await fitAcademic('#unified-fit');
  assert(life.scope.set?.length);
  assert.equal(life.fitLabel, '全体を表示');
  await selectAcademicOption('#unified-group', 'group');
  await selectAcademicOption('#unified-field', 'field');
  const field = await fitAcademic('#unified-fit');
  assert(field.scope.place.groupId && field.scope.place.fieldId);
  assert.equal(field.fitLabel, '選択に寄る');
  const fieldGroup = await fitAcademic('#unified-home');
  assert.deepEqual(fieldGroup.scope, field.scope);
  assert(fieldGroup.scale < field.scale, 'whole group fits more than the selected field');
  await click(page, '#atlas-reference-menu > summary');
  await waitFor(() => page.evaluate('document.getElementById("atlas-reference-menu").open'), 'academic comparison menu');
  const comparisonPair = await activate('#shared-comparison-nav', readAcademic, current => Boolean(current.scope.endpoints[0]));
  assert.equal(comparisonPair.fitLabel, '選択に寄る');
  const fittedPair = await fitAcademic('#unified-fit');
  const fullComparison = await fitAcademic('#unified-home');
  assert.deepEqual(fullComparison.scope, fittedPair.scope);
}
