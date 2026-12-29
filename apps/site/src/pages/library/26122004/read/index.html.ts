import { withReaderNavigation } from "../../../../lib/readerNavigation";
import atlas from "../../../../works/information/atlas.html?raw";

export const GET = () => new Response(withReaderNavigation(atlas, "26122004"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
