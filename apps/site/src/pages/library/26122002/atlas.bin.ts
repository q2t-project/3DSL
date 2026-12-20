import atlas from "../../../works/economics/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Economics_Atlas_v1.26.html"',
  },
});
