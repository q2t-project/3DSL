import atlas from "../../../../works/causality/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

export const GET = () => new Response(withReaderState(withReaderLegend(atlas, "26111901"), "26111901", atlas), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
