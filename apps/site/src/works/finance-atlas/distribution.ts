import { strToU8, zipSync } from "fflate";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import atlasSource from "./atlas.html?raw";
import archiveSource from "./archive-v116.html?raw";
import markerMesh from "./marker-mesh.js?raw";

const workPage = "/library/26120901/";
const dataPath = "/_data/library/26120901/";
const readPath = workPage + "read/";
const modelName = "Finance_Atlas.3dss.json";
const indexName = "Finance_Atlas_28_Domain_Index.csv";
const archiveName = "Finance_Atlas_Archive_v116.html";
export const bundleName = "Finance_Atlas_v0.19.0.zip";

const meshSlot = "<!-- FINANCE_ATLAS_MARKER_MESH -->";
const meshScript = `<script>${markerMesh}</script>`;
const atlas = atlasSource.replace(meshSlot, () => meshScript);
const archive = archiveSource.replace(meshSlot, () => meshScript);

export const readerHtml = atlas
  .replace(/<a\b[^>]*\bhref="https:\/\/[^">]+"[^>]*>/g, tag =>
    /\starget=/.test(tag) ? tag : tag.replace("<a ", '<a target="_blank" rel="noopener noreferrer" '))
  .replaceAll(`href="./${archiveName}#`, `href="${readPath}archive/#`)
  .replace(`href="./${modelName}" download`, `href="${dataPath}model.3dss.json" download="${modelName}"`)
  .replace(`href="./${indexName}"`, `href="${dataPath}attachments/${indexName}"`);
export const archiveHtml = archive.replace('href="./index.html"', `href="${readPath}"`);

export function downloadBundle() {
  const directory = join(process.cwd(), "public", dataPath);
  return zipSync({
    "index.html": strToU8(atlas),
    [modelName]: readFileSync(join(directory, "model.3dss.json")),
    [archiveName]: strToU8(archive),
    [indexName]: readFileSync(join(directory, "attachments", indexName)),
  }, { level: 6, mtime: new Date("2026-12-09T12:00:00Z") });
}
