import atlas from "../../../works/industry/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Industry_Atlas_v0.51.0.html"',
  },
});
