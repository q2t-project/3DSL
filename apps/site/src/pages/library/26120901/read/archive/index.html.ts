import { archiveHtml } from "../../../../../works/finance-atlas/distribution";

export const GET = () => new Response(archiveHtml, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
