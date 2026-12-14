import { productionCredit } from "../../../../config/credit.mjs";
import atlas from "../../../works/company-law/atlas.html?raw";
import { withReaderLegend } from "../../../lib/readerLegend";

const workUrl = "https://3dsl.jp/library/26120302/";
const model = atlas.match(/<script id="model" type="application\/json">([^<]+)<\/script>/);
if (!model) throw new Error("Company-law model metadata is missing");
const { document_title: title, version, revised_at: revisedAt } = JSON.parse(model[1]).document_meta ?? {};
if (typeof title !== "string" || !title || typeof version !== "string" || !/^\d+(\.\d+)+$/.test(version) ||
    typeof revisedAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(revisedAt)) {
  throw new Error("Company-law model metadata is invalid");
}
const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const revisedDate = revisedAt.slice(0, 10);
const info = '<p id="atlas-saved-info" class="quiet">'
  + "制作 " + escapeHtml(productionCredit) + "　" + escapeHtml(title) + '　保存した版 ' + version + '　改訂日 <time datetime="' + revisedDate + '">'
  + revisedDate + '</time>　<a href="' + workUrl
  + '" target="_blank" rel="noopener noreferrer">正規作品ページで最新版・訂正を確認</a>　<a href="https://3dsl.jp/policy/content-usage/" target="_blank" rel="noopener noreferrer">利用条件</a></p>';
const header = '<span id="version"></span></header>';
if (atlas.split(header).length !== 2) throw new Error("Company-law reader header changed");
const html = withReaderLegend(atlas.replace(header, () => header + info), "26120302", { workUrl });

// An opaque download keeps hosting-layer HTML transforms out of the saved work.
export const GET = () => new Response(html, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Company_Law_' + version.replace(/\./g, '_') + '.html"',
  },
});
