import { publicDir } from "astro:config/server";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getLibraryItems } from "../../../lib/libraryIndex";
import { sourceText } from "../../../../config/credit.mjs";

export function getStaticPaths() {
  return getLibraryItems().filter(item => item.hidden !== true).map(item => ({ params: { slug: item.slug } }));
}

export function GET({ params }: { params: { slug: string } }) {
  const id = params.slug;
  if (!/^\d{8}$/.test(id)) throw new Error("Unexpected work ID");
  const root = join(fileURLToPath(publicDir), "_data", "library", id);
  const model = readFileSync(join(root, "model.3dss.json"));
  const meta = JSON.parse(readFileSync(join(root, "_meta.json"), "utf8"));
  return new Response(sourceText(model, meta, "/library/" + id + "/"), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
