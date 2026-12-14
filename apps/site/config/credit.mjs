// The production credit identifies the producer, not the rights holder.
import { createHash } from "node:crypto";
export const productionCredit = "q2t-project";
export const usagePath = "/policy/content-usage/";
export const siteOrigin = "https://3dsl.jp";

export function sourceText(bytes, meta, pagePath) {
  const d = JSON.parse(bytes.toString("utf8")).document_meta;
  const policy = new URL(meta.rights?.policy || usagePath, siteOrigin);
  if (policy.origin !== siteOrigin || policy.pathname !== usagePath) throw new Error("Check policy URL");
  const references = (meta.references || []).map(ref =>
    [ref.authors, ref.title, ref.locator?.value, ref.url].filter(Boolean).join("　")
  ).filter(Boolean);
  if (!references.length && d.reference && d.reference !== siteOrigin + pagePath) references.push(d.reference);
  return [
    "3DSL　" + d.document_title,
    "制作　" + productionCredit,
    "3DSS原本の版　" + d.version,
    "モデル改訂　" + d.revised_at,
    meta.published_at && "初回公開　" + meta.published_at,
    meta.republished_at && meta.republished_at !== meta.published_at && "掲載更新　" + meta.republished_at,
    "正規ページ　" + siteOrigin + pagePath,
    "利用条件　" + policy.href,
    "原本UUID　" + d.document_uuid,
    "原本SHA-256　" + createHash("sha256").update(bytes).digest("hex"),
    meta.provenance?.structure_note,
    references.length ? "参照資料" : "参照箇所は正規ページの解説・作品情報をご確認ください。",
    ...references,
    "制作名義は著作権の帰属を示すものではありません。第三者の資料には個別の条件が適用されます。",
    "この案内による追加の許諾はありません。引用・参照の際は該当箇所と閲覧日を添えてください。",
  ].filter(Boolean).join("\n") + "\n";
}
