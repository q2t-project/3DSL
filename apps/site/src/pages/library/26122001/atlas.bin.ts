import atlas from "../../../works/linguistics/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Linguistics_Subatlas_v0.4.6.html"',
  },
});
