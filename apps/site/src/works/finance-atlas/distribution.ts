import { createHash } from "node:crypto";
import { sourceText } from "../../../config/credit.mjs";
import { strToU8, zipSync } from "fflate";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import atlasSource from "./atlas.html?raw";
import frozenAtlasSource from "./frozen-v0190.html?raw";
import frozenModel from "./frozen-v0190.3dss.json?raw";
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
const frozenAtlas = frozenAtlasSource.replace(meshSlot, () => meshScript);
const archive = archiveSource.replace(meshSlot, () => meshScript);

export const readerHtml = atlas
  .replace(/<a\b[^>]*\bhref="https:\/\/[^">]+"[^>]*>/g, tag =>
    /\starget=/.test(tag) ? tag : tag.replace("<a ", '<a target="_blank" rel="noopener noreferrer" '))
  .replaceAll(`href="./${archiveName}#`, `href="${readPath}archive/#`)
  .replace(`href="./${modelName}" download`, `href="${dataPath}model.3dss.json" download="${modelName}"`)
  .replace(`href="./${indexName}"`, `href="${dataPath}attachments/${indexName}"`);
export const archiveHtml = archive.replace('href="./index.html"', `href="${readPath}"`);

// Keep the already published four-file download byte-for-byte at its original URL.
const originalLinks = '<p><a href="./Finance_Atlas.3dss.json" download>Viewer用の3DSSを保存</a> ・ <a href="./Finance_Atlas_28_Domain_Index.csv" download>28領域の索引を保存</a></p>';
const creditedLinks = '<p><a href="https://3dsl.jp/policy/content-usage/" target="_blank" rel="noopener noreferrer">保存・再配布の条件</a> ・ <a href="./Finance_Atlas.3dss.json" download>Viewer用3DSS</a> ・ <a href="./Finance_Atlas_28_Domain_Index.csv" download>28領域索引（CSV）</a></p>';
export function downloadBundle(edition: "original" | "attribution" | "current" = "original") {
  const directory = join(process.cwd(), "public", dataPath);
  const model = edition === "current" ? readFileSync(join(directory, "model.3dss.json")) : Buffer.from(frozenModel, "utf8");
  const meta = JSON.parse(readFileSync(join(directory, "_meta.json"), "utf8"));
  const original = edition === "original";
  // A frozen copy identifies the model. The live page tracks later listing updates.
  const files: Record<string, Uint8Array> = {};
  if (!original) {
    files["SOURCE.txt"] = strToU8(sourceText(model, { ...meta, republished_at: undefined }, workPage)
      + "旧版HTMLは当時の資料です。掲載更新と訂正は正規ページをご確認ください。\n");
  }
  // ZIP stores local wall time. Match the published archive in every build timezone.
  const zip = zipSync({
    ...files,
    "index.html": strToU8(original ? frozenAtlas.replace(creditedLinks, originalLinks) : edition === "current" ? atlas : frozenAtlas),
    [modelName]: model,
    [archiveName]: strToU8(archive),
    [indexName]: readFileSync(join(directory, "attachments", indexName)),
  }, { level: 6, mtime: new Date(2026, 11, 9, 12, 0, 0) });
  if (original && createHash("sha256").update(zip).digest("hex") !==
      "2a51820e80b812ac28ddda87110813680c5bddafd66a6aa87d83ffd79d22d64b") {
    throw new Error("Preserve the original " + bundleName + " before revising its sources");
  }
  return zip;
}
