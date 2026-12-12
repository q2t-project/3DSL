import atlas from "../../../../works/chemical-engineering/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";

// Only the edition labels and gas membrane reference changed. The state fields and targets are identical.
const previousReader = "113f21c28b96ca28d0288ff29c7f4b7d64b0c8b1fb1fad300b70981d48b8160f";
export const GET = () => new Response(withReaderState(withReaderLegend(atlas, "26112101"), "26112101", atlas, [previousReader]), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
