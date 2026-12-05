import atlas from "../../../../works/time-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";

export const GET = () => new Response(withReaderLegend(atlas, "26120301"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
