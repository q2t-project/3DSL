import { withReaderNavigation } from "../../../../lib/readerNavigation";
import atlas from "../../../../works/industry/atlas.html?raw";

export const GET = () => new Response(withReaderNavigation(atlas, "26122005"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
