import { readerHtml } from "../../../../works/finance-atlas/distribution";

export const GET = () => new Response(readerHtml, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
