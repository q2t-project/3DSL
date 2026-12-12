import atlas from "../../../../works/time-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";
import { withTimeSources } from "../../../../lib/readerSources";
import { publicDir } from "astro:config/server";
import fs from "node:fs";

const meta = JSON.parse(fs.readFileSync(new URL("_data/library/26120301/_meta.json", publicDir), "utf8"));
const source = withTimeSources(atlas, meta.references);
// The 1.15.1 citation corrections preserve the 1.15.0 reading paths, point IDs and saved state.
const previousReader = "73954d803fa8c3f22d30765c8669e849942898c90fe550ca8ebd800cbcdadaac";
const html = withReaderState(withReaderLegend(source, "26120301"), "26120301", source, [previousReader]);

export const GET = () => new Response(html, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
