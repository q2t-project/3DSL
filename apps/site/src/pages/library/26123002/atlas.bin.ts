import atlas from "../../../works/heraclitus/atlas.html?raw";

export const GET = () => new Response(atlas, {headers: {"Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="Heraclitus_Atlas_v0.26.0.html"'}});
