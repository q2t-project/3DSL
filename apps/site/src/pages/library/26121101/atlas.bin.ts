import atlas from "../../../works/tractatus/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Tractatus_OneModel_v0.10.1.html"',
  },
});
