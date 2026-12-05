import atlas from "../../../../works/causality/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";

export const GET = () => new Response(withReaderLegend(atlas, "26111901"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
