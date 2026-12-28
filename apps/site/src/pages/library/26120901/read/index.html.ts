import { withBlackReader } from "../../../../lib/blackReader";
import { readerHtml } from "../../../../works/finance-atlas/distribution";

export const GET = () => new Response(withBlackReader(readerHtml, "26120901"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
