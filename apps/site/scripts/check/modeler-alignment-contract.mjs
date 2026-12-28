import assert from 'node:assert/strict';
import { setMaxListeners } from 'node:events';
import { readFile } from 'node:fs/promises';
import Ajv from '../../../reconstruction/ssot/vendor/ajv/dist/ajv.js';
import { createUiPropertyController } from '../../../reconstruction/ssot/modeler_app/ui/controllers/uiPropertyController.js';
import { createUiFileController } from '../../../reconstruction/ssot/modeler_app/ui/controllers/uiFileController.js';
import { createHubCoreControllers } from '../../../reconstruction/ssot/modeler_app/ui/hubFacade.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const schemaText = await read('../../../../packages/schemas/release/v2.0.0/3DSS.schema.json');
const schemas = [JSON.parse(schemaText), JSON.parse(await read('../../../../packages/schemas/release/v2.1.0/3DSS.schema.json'))];
const sample = JSON.parse(await read('../../../../packages/3dss-content/canonical/valid/sample01_minimal.3dss.json'));
const html = await read('../../../reconstruction/ssot/modeler_app/index.html');
const select = html.match(/<select\b[^>]*data-role="prop-text-align"[^>]*>([\s\S]*?)<\/select>/)?.[1];
assert(select, 'marker alignment field must exist');
const options = [...select.matchAll(/<option\b[^>]*value="([^"]*)"[^>]*>/g)].map(m => m[1].replaceAll('&amp;', '&'));

// Node-side DOM boundary only. Match HTMLSelectElement.value semantics:
// assigning an unmatched value clears selection; "" with the default option
// actually selected is distinct from selectedIndex=-1.
class Input extends EventTarget {
  constructor(options = null) {
    super();
    this.options = options;
    this.rawValue = '';
    this.selectedIndex = options ? 0 : -1;
  }
  get value() {
    return this.options ? (this.options[this.selectedIndex] ?? '') : this.rawValue;
  }
  set value(value) {
    if (this.options) this.selectedIndex = this.options.indexOf(String(value));
    else this.rawValue = String(value);
  }
}
const roleNames = ['prop-name', 'prop-text-content', 'prop-text-size', 'prop-text-writing-mode',
  'prop-text-align', 'prop-text-front-x', 'prop-text-front-y', 'prop-text-front-z',
  'prop-text-up-x', 'prop-text-up-y', 'prop-text-up-z', 'prop-x', 'prop-y', 'prop-z'];
const clone = structuredClone;
const textOf = scene => scene.points[0].appearance.marker.text;
const original = { fetch: globalThis.fetch, Ajv: globalThis.Ajv, window: globalThis.window, document: globalThis.document };
let cases = 0;
globalThis.Ajv = Ajv;
globalThis.fetch = async () => new Response(schemaText);
globalThis.document = { activeElement: null };

try {
  const { createCoreControllers } = await import('../../../reconstruction/ssot/modeler_app/runtime/core/coreControllers.js');

  for (const schema of schemas) {
    const uri = schema.$defs.validator.schema_uri.const;
    const allowed = schema.$defs.point.marker_text.properties.align.enum;
    for (const align of [...allowed, undefined]) {
      const tag = `${uri.split('#').at(-1)} /${align ?? '(absent)'}`;
      const scene = clone(sample);
      scene.document_meta.schema_uri = uri;
      if (align === undefined) delete textOf(scene).align;
      else textOf(scene).align = align;
      const second = clone(scene.points[0]);
      second.meta.uuid = '11111111-1111-4111-8111-111111111113';
      second.signification.name = 'P02';
      second.appearance.position = [16, 0, 0];
      second.appearance.marker.text.content = 'P02';
      second.appearance.marker.text.align = allowed[1];
      scene.points.push(second);
      const modeler = createCoreControllers({ emit() {} });
      await modeler.validator.ensureInitialized();
      const core = createHubCoreControllers({ core: modeler });
      assert(core.validateStrict(scene), JSON.stringify(core.getStrictErrors()));
      modeler.document.set(clone(scene), { intent: 'open' });

      const controls = new Map(roleNames.map(role => [role, new Input(role === 'prop-text-align' ? options : null)]));
      const root = { querySelector: selector => controls.get(selector.match(/^\[data-role="([^"]+)"\]$/)?.[1]) ?? null };
      const abort = new AbortController();
      setMaxListeners(0, abort.signal);
      let status = '';
      const property = createUiPropertyController({
        root, core, signal: abort.signal, setHud: message => { status = message; },
      });
      const uuid = scene.points[0].meta.uuid;
      const field = role => controls.get(role);
      const change = (role, value, event = 'input') => {
        const input = field(role);
        input.value = value;
        input.dispatchEvent(new Event(event));
      };
      const apply = () => {
        assert(property.applyActiveEdits(), `${tag}: ${status}`);
        assert(!property.isDirty(), `${tag}: applied input stayed dirty`);
        assert(core.validateStrict(core.getDocument()), JSON.stringify(core.getStrictErrors()));
      };
      property.showProperty({ uuid });
      const before = clone(core.getDocument());

      // Regression: editing unrelated fields must never remove an align value.
      // No change event is sent to the alignment select.
      change('prop-name', 'modified name');
      change('prop-text-content', 'modified label');
      change('prop-text-size', 8);
      change('prop-x', 4);
      assert.deepEqual(core.getDocument(), before, `${tag}: draft mutated document`);
      apply();
      const after = clone(before);
      after.points[0].signification.name = 'modified name';
      after.points[0].appearance.position[0] = 4;
      textOf(after).content = 'modified label';
      textOf(after).size = 8;
      assert.deepEqual(core.getDocument(), after, `${tag}: unrelated edit changed more than intended`);
      assert(core.isDirty());
      assert(core.undo());
      property.refreshActiveFromDoc();
      assert.deepEqual(core.getDocument(), before, `${tag}: Undo did not restore exact original`);
      assert(!core.canUndo(), `${tag}: Apply created more than one history step`);
      assert(!core.isDirty());
      assert(core.redo());
      property.refreshActiveFromDoc();
      assert.deepEqual(core.getDocument(), after, `${tag}: Redo did not restore exact edited document`);
      assert.equal(field('prop-text-align').value, align ?? '', `${tag}: select displayed a different alignment`);

      // Use the actual Save As controller with an in-memory file-handle adapter.
      // This exercises strict validation, snapshot generation, verified write,
      // dirty-state completion and real core import/normalization on re-open.
      let saved = '';
      const handle = {
        name: 'model.3dss.json',
        async createWritable() {
          return { async write(data) { saved = typeof data === 'string' ? data : await data.text(); }, async close() {} };
        },
        async getFile() { return new Blob([saved]); },
      };
      globalThis.window = { showSaveFilePicker: async () => handle };
      const file = createUiFileController({ core, elements: {}, appTitle: 'Modeler', setHud: message => { status = message; } });
      file.setExtraDirtyProvider(property.isDirty);
      await file.handleFileAction('saveas');
      assert(saved, `${tag}: no saved bytes (${status})`);
      assert.deepEqual(JSON.parse(saved), after, `${tag}: saved snapshot changed alignment or other fields`);
      assert(!core.isDirty());
      const { strictDoc, extras } = await modeler.import.normalize(JSON.parse(saved));
      assert.equal(extras, null, `${tag}: re-open discarded data`);
      assert(core.validateStrict(strictDoc), JSON.stringify(core.getStrictErrors()));
      modeler.document.set(strictDoc, { intent: 'open' });
      property.showProperty({ uuid });
      assert.deepEqual(core.getDocument(), after);
      assert.equal(field('prop-text-align').value, align ?? '');

      // A same-value explicit edit must not create history or document dirty state.
      change('prop-text-align', align ?? '', 'change');
      apply();
      assert(!core.canUndo());
      assert(!core.isDirty());
      assert.deepEqual(core.getDocument(), after);

      // A value cleared because no option matched is not the selected default.
      change('prop-text-align', 'unmatched-option', 'change');
      assert.equal(field('prop-text-align').selectedIndex, -1);
      change('prop-name', 'unmatched input retained');
      apply();
      const retained = clone(after);
      retained.points[0].signification.name = 'unmatched input retained';
      assert.deepEqual(core.getDocument(), retained, `${tag}: unmatched option became an implicit reset`);

      // A programmatic select synchronization without a field change event is
      // not an explicit align edit, even when its new value is a valid option.
      field('prop-text-align').value = align === undefined ? allowed[0] : '';
      change('prop-name', 'selection sync retained');
      apply();
      retained.points[0].signification.name = 'selection sync retained';
      assert.deepEqual(core.getDocument(), retained, `${tag}: non-edited option altered model`);

      const next = allowed.find(value => value !== align);
      change('prop-text-align', next, 'change');
      apply();
      const explicit = clone(retained);
      textOf(explicit).align = next;
      assert.deepEqual(core.getDocument(), explicit, `${tag}: explicit edit was not isolated`);
      change('prop-text-align', '', 'change');
      assert.equal(field('prop-text-align').selectedIndex, 0);
      apply();
      const reset = clone(explicit);
      delete textOf(reset).align;
      assert.deepEqual(core.getDocument(), reset, `${tag}: explicit default did not remove property`);
      assert(core.undo());
      property.refreshActiveFromDoc();
      assert.deepEqual(core.getDocument(), explicit);
      assert(core.redo());
      property.refreshActiveFromDoc();
      assert.deepEqual(core.getDocument(), reset);
      await file.handleFileAction('save');
      assert.deepEqual(JSON.parse(saved), reset, `${tag}: explicit default was not saved`);
      assert(!core.isDirty());

      // Selection changes apply the previous point's draft via the existing
      // gate, but do not carry the align edit flag to the next point.
      change('prop-text-align', next, 'change');
      assert(property.requestSelectionChange([second.meta.uuid]));
      core.setSelection([second.meta.uuid]);
      property.syncFromSelection();
      assert.equal(property.getActiveUuid(), second.meta.uuid);
      assert.equal(field('prop-text-align').value, allowed[1]);
      const appliedBeforeSwitch = clone(reset);
      textOf(appliedBeforeSwitch).align = next;
      assert.deepEqual(core.getDocument(), appliedBeforeSwitch);
      field('prop-text-align').value = '';
      change('prop-name', 'second point edited');
      apply();
      appliedBeforeSwitch.points[1].signification.name = 'second point edited';
      assert.deepEqual(core.getDocument(), appliedBeforeSwitch, `${tag}: previous point alignment edit leaked across selection`);

      // Explicit discard also drops the field edit, not its stored value.
      change('prop-text-align', '', 'change');
      property.discardEdits();
      change('prop-name', 'second point after discard');
      apply();
      appliedBeforeSwitch.points[1].signification.name = 'second point after discard';
      assert.deepEqual(core.getDocument(), appliedBeforeSwitch, `${tag}: discarded alignment edit leaked`);
      abort.abort();
      cases++;
    }
    assert.deepEqual([...options].sort(), ['', ...allowed].sort(), 'alignment select must cover each schema value exactly once plus default');
  }
  console.log(`[modeler-alignment-contract] PASS: ${cases}/20 schema/alignment cases; actual controller + core + strict validator + in-memory verified Save/Undo/Redo/reopen; DOM boundary simulated.`);
} finally {
  globalThis.fetch = original.fetch;
  for (const key of ['Ajv', 'window', 'document']) {
    if (original[key] === undefined) delete globalThis[key];
    else globalThis[key] = original[key];
  }
}
