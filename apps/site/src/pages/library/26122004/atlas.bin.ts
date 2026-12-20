import atlas from "../../../works/information/atlas.html?raw";

export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Info_Atlas_07.html"',
  },
});
