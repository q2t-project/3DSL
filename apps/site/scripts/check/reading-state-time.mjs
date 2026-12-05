import assert from 'node:assert/strict';
import { waitFor } from './site-browser.mjs';

export const timeReadingStateCase = {
  id: '26120301',
  view: `(() => ({selection:selected,read:layer,angle:[yaw,pitch,roll],center:target,scale,pan,width,height,
    viewportBase:[baseWidth,baseHeight],point:project(nodes.get('len13').xyz).slice(0,2),
    title:panel.querySelector('h2')?.textContent??''}))()`,
  initial: `layer==='abstract' && selected===null && activeLens===null && !dialog.open`,
  layout: `(() => {const rect=map.getBoundingClientRect(),point=project(nodes.get('len13').xyz);
    return {ready:rect.width>0&&rect.height>0&&width>0&&height>0&&baseWidth>0&&baseHeight>0&&
      [yaw,pitch,roll,scale,globalScale,...target,...pan,...point].every(Number.isFinite)&&
      scale>0&&globalScale>0&&!!map.querySelector('[data-point]'),
      width:rect.width,height:rect.height,rendererWidth:width,rendererHeight:height,point};})()`,
  setup: async ({ click, key, settle }) => {
    await click('[data-lens="len13"]');
    await click('#panel [data-core-fit="branch"]');
    await key('#map', 'ArrowRight');
    await click('#plus');
    await settle();
  },
};

// The real controls create each state. The adapter is only used to save,
// restore and inspect the result, including paths back out of a reading.
export async function checkTimeReadingState({ page, width, go, click, choose, key, settle }) {
  const id = timeReadingStateCase.id;
  const native = async selector => { await click(page, selector); await settle(); };
  const evaluate = expression => page.evaluate(expression);
  const capture = () => evaluate('window.__3dslReadingState.capture()');
  const apply = saved => evaluate(`window.__3dslReadingState.restore(${JSON.stringify(saved)})`);
  const view = () => evaluate(timeReadingStateCase.view);
  async function ready() {
    await waitFor(() => evaluate(`typeof window.__3dslReadingState?.capture==='function'&&(${timeReadingStateCase.layout}).ready`), 'Time reader rendering');
    await settle();
  }
  async function navigate() { await go(page, `/library/${id}/read/`); await ready(); }
  function near(a, b, label) {
    assert(Math.abs(a - b) < 1e-7 * Math.max(1, Math.abs(b)), `${label}: ${a} / ${b}`);
  }
  function sameView(actual, expected, label) {
    for (const k of ['selection', 'read', 'angle', 'center', 'title', 'viewportBase']) assert.deepEqual(actual[k], expected[k], `${label}: ${k}`);
    const [bw, bh] = expected.viewportBase;
    const ratio = Math.min(actual.width / bw, actual.height / bh) / Math.min(expected.width / bw, expected.height / bh);
    near(actual.scale, expected.scale * ratio, label + ': camera scale');
    for (let i = 0; i < 2; i++) {
      near(actual.pan[i], expected.pan[i] * ratio, label + ': camera pan ' + i);
      near(actual.point[i] - [actual.width, actual.height][i] / 2,
        (expected.point[i] - [expected.width, expected.height][i] / 2) * ratio, label + ': model projection ' + i);
    }
  }
  async function roundtrip(label, resize = false) {
    await settle();
    const saved = await capture(), expected = await view();
    await navigate(); assert.equal(await apply(saved), true); await ready();
    sameView(await view(), expected, label);
    assert.deepEqual(await capture(), saved, label + ': complete reader state');
    assert.deepEqual(await evaluate('[document.body.inert,dialog.inert]'), [false, false], label + ': inert cleanup');
    if (resize) {
      const other = width === 360 ? 1280 : 360;
      try {
        await page.cmd('Emulation.setDeviceMetricsOverride', { width: other, height: 800, deviceScaleFactor: 1, mobile: other === 360 });
        await navigate(); assert.equal(await apply(saved), true); await ready();
        sameView(await view(), expected, label + ': other viewport');
        const migrated = await capture();
        await navigate(); assert.equal(await apply(migrated), true); await ready();
        sameView(await view(), expected, label + ': resized bookmark reload');
      } finally {
        await page.cmd('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: width === 360 });
        await navigate(); assert.equal(await apply(saved), true); await ready();
      }
      sameView(await view(), expected, label + ': original viewport again');
      assert.deepEqual(await capture(), saved, label + ': original reader position');
    }
    return saved;
  }
  async function closed() { if (await evaluate('dialog.open')) await native('#closeDialog'); }
  async function lens(value) { await closed(); await native(`[data-lens="${value}"]`); }
  async function rejects(changes) {
    for (const change of changes) {
      const result = await evaluate(`(() => {
        const api=window.__3dslReadingState,before=api.capture(),bad=structuredClone(before);
        ${change}
        let rejected=false;try{api.restore(bad);}catch{rejected=true;}
        return {rejected,unchanged:JSON.stringify(api.capture())===JSON.stringify(before),inert:[document.body.inert,dialog.inert]};
      })()`);
      assert.deepEqual(result, { rejected: true, unchanged: true, inert: [false, false] }, 'Time atomic rejection: ' + change);
    }
  }

  await navigate(); assert(await evaluate(timeReadingStateCase.initial));
  await timeReadingStateCase.setup({ click: native, key, choose, evaluate, settle });
  await native('#recordShelf > summary'); await native('#scaleReader > summary');
  await roundtrip('Time question, explanation and camera', true);
  await rejects([
    'bad.schema=2;', 'bad.state.layer="missing-layer";', 'bad.state.selected="missing-point";',
    'bad.camera.scale=0;', 'bad.camera.target[0]=Infinity;', 'bad.viewportBase.width=0;',
    'bad.state.activeLens="missing-lens";', 'bad.state.activeCell="2-2";',
    'bad.state.historyMapTrack="missing-track";', 'bad.reader.scaleReader="true";',
    'delete bad.camera.target[1];', 'delete bad.reader.details[0];',
    'bad.extra="unrecognized";', 'Object.setPrototypeOf(bad.state,{inherited:true});',
    // The shape is valid JSON, but the regenerated panel has no such extra
    // disclosure. This reaches application and verifies rollback as well.
    'bad.reader.details.push(true);',
  ]);
  for (const value of ['seq13', 'len13', 'now13', 'dir13', 'timing15']) {
    await lens(value); await roundtrip('Time lens ' + value);
  }
  await lens('now13'); const beforeZoom = await view();
  await native('#panel [data-core-fit="branch"]'); await roundtrip('Time saved question zoom return');
  await native('#panel [data-core-fit="back"]'); sameView(await view(), beforeZoom, 'Time question zoom returns');

  await native('#moreRoutes > summary'); await native('#scenes [data-tour="station"]');
  await native('#next'); await native('#next'); await roundtrip('Time scene tour');
  assert.deepEqual(await evaluate('[tour.id,step,selected]'), ['station', 2, 'sync']);
  await native('#next'); assert.deepEqual(await evaluate('[step,selected]'), [3, 'sim']);
  await native('#prev'); assert.deepEqual(await evaluate('[step,selected]'), [2, 'sync']);
  await native('#issues'); await native('#dlgBody [data-issue="exists"][data-node="grow"]');
  await roundtrip('Time competing answers');
  assert.deepEqual(await evaluate('[activeIssue.id,selected]'), ['exists', 'grow']);

  await lens('len13'); const pairOriginView = await view();
  await native('#pairs'); await native('#dlgBody [data-pair="bergson-einstein"]');
  const pairView = await view(); await native('#panel [data-pair-person="bergson"]');
  await roundtrip('Time comparison person and return', true);
  await native('#contextBack'); sameView(await view(), pairView, 'Time person returns to comparison');
  await native('#pairRecords [data-pair-record="1"]'); await roundtrip('Time comparison source dialog');
  assert.deepEqual(await evaluate('[dialog.open,readingDialog.kind,readingDialog.index]'), [true, 'pair-record', 1]);
  await native('#closeDialog'); await native('#contextBack'); sameView(await view(), pairOriginView, 'Time comparison returns to its question');

  await lens('timing15'); await native('#checkExamples > summary');
  await native('[data-practice-cell="1-0"]'); await native('[data-practice-point="plan15"]');
  await roundtrip('Time practice cell');
  assert.deepEqual(await evaluate('[cellKey(activeCell),selected]'), ['1-0', 'plan15']);
  await native('#contextBack');
  assert(await evaluate('document.activeElement?.dataset.practiceCell==="1-0" && document.getElementById("checkExamples").open'));
  await native('[data-open-operations]'); await native('[data-operation-point="authority15"]');
  await roundtrip('Time operational comparison'); await native('#contextBack');
  assert(await evaluate('document.activeElement?.hasAttribute("data-open-operations")'));

  await native('#history'); await native('#dlgBody [data-open-life="history"]');
  await native('[data-life-scope="empirical"]'); await native('#lifeModes [data-life-reading="cohort"]');
  await native('#panel [data-life-point="older21"]'); await key('#map', 'ArrowRight');
  const surveyView = await view();
  await native('#panel [data-life-scope="observations"]'); await native('#lifeModes [data-life-reading="sameage"]');
  await native('#panel [data-life-point="a21"]'); await roundtrip('Time life records and cached survey view');
  await native('#panel [data-life-scope="empirical"]');
  sameView(await view(), surveyView, 'Time survey view and reading return');
  assert.deepEqual(await evaluate('[lifeScope,lifeReading.id,lifeFocus]'), ['empirical', 'cohort', 'older21']);
  await native('#contextBack'); await native('#contextBack');
  assert(await evaluate('dialog.open && readingDialog.type==="history"')); await closed();

  await native('#issues'); await native('#dlgBody [data-open-passage="issue"]');
  for (const selector of ['[data-pass-ref="r11"]', '[data-pass-theory="grow"]']) {
    assert(await evaluate(`(() => { const radio = document.querySelector('#passageControls ' + ${JSON.stringify(selector)});
      radio.focus(); return document.activeElement === radio; })()`));
    await page.cmd('Input.dispatchKeyEvent', {type:'keyDown', key:' ', code:'Space', windowsVirtualKeyCode:32, text:' '});
    await page.cmd('Input.dispatchKeyEvent', {type:'keyUp', key:' ', code:'Space', windowsVirtualKeyCode:32});
    await settle();
  }
  await native('#panel [data-pass-point="bell09"]'); const passageView = await view();
  await native('#panel [data-passage-argument]'); await native('#panel [data-argument-reading="prior"]');
  await native('#panel [data-argument-point="relief17"]'); await roundtrip('Time passage argument and original assumptions');
  await native('#contextBack'); sameView(await view(), passageView, 'Time argument returns to events');
  assert.deepEqual(await evaluate('[passRef,passTheory,passFocus]'), ['r11', 'grow', 'bell09']);
  await native('#contextBack'); assert(await evaluate('dialog.open && readingDialog.type==="issues"')); await closed();

  await lens('now13'); const theoryOriginView = await view();
  await native('#panel [data-theory-track="existence"]'); await choose('#theorySelect', 'dependence');
  await native('#panel [data-theory-node-choice="abs"]'); await roundtrip('Time background theory');
  await native('#contextBack'); sameView(await view(), theoryOriginView, 'Time theory returns to its question');
  await native('#overview'); await native('#panel [data-open-branch="duration23"]');
  const branchView = await view(); await native('#panel [data-branch-zoom="in"]');
  await roundtrip('Time branch zoom return'); await native('#panel [data-branch-zoom="back"]');
  sameView(await view(), branchView, 'Time branch zoom restores original view');
  await native('#panel .branch-sources > summary'); await native('#panel [data-branch-source="bergson"]');
  await roundtrip('Time branch source return'); await native('#contextBack');
  sameView(await view(), branchView, 'Time source returns to its branch');
  assert(await evaluate('panel.querySelector(".branch-sources").open'));
  await choose('#branchSelect', 'scope24'); const forkOriginView = await view();
  await native('#panel [data-focus-fork="exists"]'); await roundtrip('Time branch fork and chained zoom return');
  await native('#panel [data-branch-zoom="back"]');
  sameView(await view(), forkOriginView, 'Time fork returns to its branch view');

  await lens('now13'); await native('#recordShelf > summary'); const recordOriginView = await view();
  await native('#panel [data-record="0"]');
  await native('#panel .record-timeline > summary');
  await native('#panel [data-evidence-track="1"][data-evidence-stop="2"]');
  await roundtrip('Time related record with original question'); await native('#contextBack');
  sameView(await view(), recordOriginView, 'Time evidence returns to question');
  assert(await evaluate('document.activeElement?.dataset.record==="0" && document.getElementById("recordShelf").open'));
  await native('#panel [data-lens-chronology="1"]'); await native('#historyMapOpen');
  await native('#panel [data-map-stop="einstein"]'); await roundtrip('Time chronology with record origin');
  await native('#contextBack'); await native('#dlgBody [data-history-context]');
  sameView(await view(), recordOriginView, 'Time chronology returns to original question');
  assert(await evaluate('document.activeElement?.dataset.lensChronology==="1"'));

  const crossOriginView = await view(); await native('#crossRead'); await native('#dlgBody [data-cross="9"]');
  await native('#dlgBody .cross-history-link'); await roundtrip('Time cross-question chronology dialog');
  await native('#historyMapOpen'); await roundtrip('Time chronology map');
  await native('#panel [data-map-stop="bergson"]'); await roundtrip('Time chronology stop with cross-question return');
  await native('#contextBack'); await native('#dlgBody [data-history-context]');
  assert(await evaluate('dialog.open && readingDialog.kind==="cross" && crossIndex===9'));
  sameView(await view(), crossOriginView, 'Time chronology returns to original cross-question view');
  await roundtrip('Time selected cross-question'); await closed();

  await native('#index'); await choose('#kindFilter', 'history');
  await evaluate('document.getElementById("nodeSearch").focus()');
  await page.cmd('Input.insertText', { text: '1889' }); await settle();
  await roundtrip('Time index search, type and dialog');
  assert.deepEqual(await evaluate('[document.getElementById("nodeSearch").value,document.getElementById("kindFilter").value,!!document.querySelector("#indexList [data-node=bergson]")]'), ['1889', 'history', true]);
  await rejects([
    'bad.reader.dialog.view.filter="missing-kind";', 'bad.reader.dialog.view.query="x".repeat(8193);',
    'bad.reader.dialog.view.kind="missing-dialog";', 'bad.reader.dialog.details.push(true);',
  ]);
  await native('#indexList [data-node="bergson"]');
  assert(await evaluate('!dialog.open && selected==="bergson" && !document.body.inert && !dialog.inert'));
  for (const selector of ['#pairs', '#issues', '#history', '#about']) {
    await native(selector); await roundtrip('Time information dialog ' + selector); await closed();
  }
  await native('#atlas-common-legend'); await native('#atlas-common-legend-detail');
  await roundtrip('Time detailed legend dialog'); await closed();
  await native('#all'); await roundtrip('Time all elements');
  return { id, width, modes: 'overview/questions/scenes/pairs/issues/practice/operations/life/passage/argument/theory/branches/records/history/index/dialogs', camera: 'same viewport and 360↔1280', validation: 'strict rejection and rollback' };
}
