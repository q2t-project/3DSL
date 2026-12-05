import atlas from "../../../../works/time-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withTimeSources } from "../../../../lib/readerSources";
import { publicDir } from "astro:config/server";
import fs from "node:fs";

const meta = JSON.parse(fs.readFileSync(new URL("_data/library/26120301/_meta.json", publicDir), "utf8"));
const html = withReaderLegend(withTimeSources(atlas, meta.references), "26120301");

export const GET = () => new Response(html, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
