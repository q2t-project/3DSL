import { downloadBundle } from "../../../works/finance-atlas/distribution";

export const GET = () => new Response(Uint8Array.from(downloadBundle("attribution")), {
  headers: { "Content-Type": "application/zip" },
});
