import atlas from "../../../works/bergson/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Bergson_Atlas_v0.10.0.html"',
  },
});
