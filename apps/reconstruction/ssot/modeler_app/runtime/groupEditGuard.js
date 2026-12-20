// G2 research adapter for a validated, bare scene. This module has no
// mutator. Call it against current Core state and the current projection at
// command time. Never pass its result to a later write as an authorization.
import { indexGroups, plan } from '../../shared/groups.js';
import { sceneElementKinds } from '../../shared/sceneReferences.js';

const uid = element => element.meta.uuid;
const references = line => ['end_a', 'end_b'].map(side => {
  const end = line.appearance[side];
  return end.ref ?? end.surface_ref;
}).filter(Boolean);
const mask = ids => ids == null ? null : new Set(ids);

function guardState(core, { scopeIds, filteredIds, foldVisibleIds }) {
  const scene = core.document.get();
  if (!scene || core.work.getContext()) throw new Error('G2 bare scene required');
  const elements = new Map(sceneElementKinds.flatMap(k => (scene[k] ?? []).map(e => [uid(e), e])));
  const groups = indexGroups(scene);
  const frame = core.uiState.get().frameIndex;
  const scope = mask(scopeIds), filter = mask(filteredIds), fold = mask(foldVisibleIds);
  const locks = new Set(core.lock.list()), hidden = new Set(core.visibility.listHidden());
  const solo = core.visibility.getSolo();
  // A semantic group ID, if supplied, protects its full closure. Outliner
  // folders and their collapsed state have no authority over membership.
  for (const [id, members] of groups) {
    if (locks.has(id)) for (const member of members) locks.add(member);
    if (hidden.has(id)) for (const member of members) hidden.add(member);
  }
  function check(id, partial, changed = true) {
    const e = elements.get(id);
    if (!e) return 'not-element';
    if (changed && locks.has(id)) return 'locked';
    if (hidden.has(id)) return 'hidden';
    if (solo && solo !== id && !groups.get(solo)?.has(id)) return 'solo';
    const frames = e.appearance?.frames ?? e.frames;
    if (Array.isArray(frames) ? frames.length && !frames.includes(frame)
      : Number.isInteger(frames) && frames !== frame) return 'frame';
    if (scope && !scope.has(id)) return 'scope';
    if (filter && !filter.has(id)) return 'filter';
    if (partial && fold && !fold.has(id)) return 'fold';
    return null;
  }
  // A visible line never promotes a hidden endpoint to an editable point.
  // An unchanged external anchor may be locked, but must remain inspectable.
  function inspect(changed, partial) {
    const errors = [];
    const required = new Set(changed);
    for (const line of scene.lines ?? []) {
      if (changed.has(uid(line))) for (const id of references(line)) required.add(id);
    }
    for (const id of required) {
      const code = check(id, partial, changed.has(id));
      if (code) errors.push({ code, id });
    }
    return errors;
  }
  return { scene, groups, fold, inspect };
}

// Preserve the user's actual selection. No dropping hidden members out of
// a mixed selection, no promotion to a representative, and no group as UUID.
// This gate alone cannot authorize movement or another structural mutation.
export function guardPartialSelection(core, options = {}) {
  const { inspect } = guardState(core, options);
  const selected = new Set(core.selection.get());
  const errors = selected.size ? inspect(selected, true) : [{ code: 'empty' }];
  return { status: errors.length ? 'blocked' : 'ready', errors,
    editable: errors.length ? [] : [...selected] };
}

// Explicit group IDs are required. Compute the full move even if a projection
// suppresses the members. Moving a referenced point changes the effective
// geometry of every incident line, including unrelated/unowned internal lines.
export function planWholeMove(core, groupIds, delta, options = {}) {
  const { scene, groups, fold, inspect } = guardState(core, options);
  const result = plan(scene, groupIds, delta);
  const members = new Set(groupIds.flatMap(id => [...groups.get(id)]));
  const moved = new Set(result.moved);
  const touched = new Set(members);
  for (const line of scene.lines ?? []) {
    if (references(line).some(id => moved.has(id))) touched.add(uid(line));
  }
  const errors = [...result.errors, ...inspect(touched, false)];
  // No draft or live document references escape through the result.
  return structuredClone({ ...result, status: errors.length ? 'blocked' : result.status,
    errors, touched: [...touched], omitted: fold ? [...touched].filter(id => !fold.has(id)) : [] });
}
