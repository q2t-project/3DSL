import atlas from "../../../../works/information/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
