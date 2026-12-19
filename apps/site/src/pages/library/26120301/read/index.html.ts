import { withBlackReader } from "../../../../lib/blackReader";
import atlas from "../../../../works/time-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";
import { withTimeSources } from "../../../../lib/readerSources";
import { publicDir } from "astro:config/server";
import fs from "node:fs";

const meta = JSON.parse(fs.readFileSync(new URL("_data/library/26120301/_meta.json", publicDir), "utf8"));
const source = withTimeSources(atlas, meta.references);
const html = withReaderState(withReaderLegend(source, "26120301"), "26120301", source);

export const GET = () => new Response(withBlackReader(html, "26120301"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
