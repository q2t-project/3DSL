import atlas from "../../../../works/chemical-engineering/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

export const GET = () => new Response(withReaderState(withReaderLegend(atlas, "26112101"), "26112101", atlas), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
