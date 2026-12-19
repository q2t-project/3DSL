import { withBlackReader } from "../../../../lib/blackReader";
import atlas from "../../../../works/causality/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

export const GET = () => new Response(withBlackReader(withReaderState(withReaderLegend(atlas, "26111901"), "26111901", atlas), "26111901"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
