// Bibliographic records live in the work's _meta.json. The guide keeps source
// IDs and the explanation of what a source supports, not another URL registry.
export type ReadingSourceLink = { label: string } & (
  { reference: string; fragment?: string; url?: never } | { url: string; reference?: never }
);
export type ReaderSource = { title: string; url: string };
const referenceId = /^[a-z][a-z0-9-]{0,63}$/;
const timeSourceMarker = "__3DSL_REFERENCE_REGISTRY__";

function externalUrl(value: unknown, context: string): string {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f]/u.test(value)) {
    throw new Error(`${context}: source URL must be an absolute web URL without control characters`);
  }
  let parsed: URL;
  try { parsed = new URL(value); }
  catch { throw new Error(`${context}: invalid source URL`); }
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new Error(`${context}: source URL must use HTTP(S) without credentials`);
  }
  return value;
}

export function readerSourceRegistry(references: unknown, workId: string): Record<string, ReaderSource> {
  if (!Array.isArray(references) || references.length === 0) {
    throw new Error(`${workId}: _meta.references must contain the reader's sources`);
  }
  const entries: [string, ReaderSource][] = [];
  const ids = new Set<string>();
  for (const reference of references) {
    if (!reference || typeof reference !== "object" || Array.isArray(reference) ||
        typeof reference.id !== "string" || !referenceId.test(reference.id)) {
      throw new Error(`${workId}: each reader source requires a stable reference ID`);
    }
    if (ids.has(reference.id)) throw new Error(`${workId}: duplicate reference ID ${reference.id}`);
    if (typeof reference.title !== "string" || !reference.title.trim()) {
      throw new Error(`${workId}/${reference.id}: source title is required`);
    }
    ids.add(reference.id);
    entries.push([reference.id, {
      title: reference.title,
      url: externalUrl(reference.url, `${workId}/${reference.id}`),
    }]);
  }
  return Object.fromEntries(entries);
}

export function resolveReadingSources(links: ReadingSourceLink[], references: unknown, workId: string) {
  const registry = links.some(link => "reference" in link) ? readerSourceRegistry(references, workId) : null;
  return links.map(link => {
    if ("reference" in link) {
      const id = link.reference;
      if (!id || !registry || !Object.hasOwn(registry, id)) {
        throw new Error(`${workId}: reading path references an unknown source ${id}`);
      }
      const source = registry[id];
      const target = new URL(source.url);
      if (link.fragment) target.hash = link.fragment;
      return { label: link.label, title: source.title, url: target.href, referenceId: id };
    }
    return { label: link.label, url: externalUrl(link.url, workId), title: "", referenceId: null };
  });
}

function validateTimeReferenceLinks(graph: Record<string, any>, registry: Record<string, ReaderSource>) {
  const nodeIds = new Set(graph.nodes.map((node: { id: string }) => node.id));
  function walk(value: unknown, location: string) {
    if (Array.isArray(value)) {
      value.forEach(item => walk(item, `${location}[]`));
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (location === "graph" && key === "sources") continue;
      const childLocation = `${location}.${key}`;
      if (["source", "sources", "refs"].includes(key)) {
        const ids = typeof child === "string" ? [child] : child;
        if (!Array.isArray(ids) || !ids.every(id => typeof id === "string")) {
          throw new Error(`26120301: invalid source references at ${childLocation}`);
        }
        // These two lists point to historical people/records in the graph.
        // Their bibliography is in .refs and each record's .source instead.
        const points = childLocation === "graph.theoryAtlas.tracks[].sources" ||
          childLocation === "graph.crossBranches[].sources";
        for (const id of ids) {
          if (points ? !nodeIds.has(id) : !Object.hasOwn(registry, id)) {
            throw new Error(`26120301: unknown ${points ? "point" : "source"} ${id} at ${childLocation}`);
          }
        }
      }
      walk(child, childLocation);
    }
  }
  walk(graph, "graph");
}

export function withTimeSources(html: string, references: unknown): string {
  const registry = readerSourceRegistry(references, "26120301");
  const script = /<script\b(?=[^>]*\bid=["']graph["'])[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!script) throw new Error("26120301: Time Atlas graph is missing");
  const graph = JSON.parse(script[1]);
  if (graph.sources !== timeSourceMarker) throw new Error("26120301: Time Atlas source template is missing");
  validateTimeReferenceLinks(graph, registry);
  const marker = `"sources":"${timeSourceMarker}"`;
  if (script[1].split(marker).length !== 2) throw new Error("26120301: ambiguous source template");
  // Escape '<' so even a future title containing '</script>' remains JSON.
  const sourceJson = JSON.stringify(registry).replace(/</g, "\\u003c");
  const populated = script[1].replace(marker, () => `"sources":${sourceJson}`);
  const result = html.replace(script[0], () => script[0].replace(script[1], () => populated));
  if (result.includes(timeSourceMarker)) throw new Error("26120301: unresolved source template");
  return result;
}
