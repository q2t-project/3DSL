import atlas from "../../../../works/chemical-engineering/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";

export const GET = () => new Response(withReaderLegend(atlas, "26112101"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
