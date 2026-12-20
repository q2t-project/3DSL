import atlas from "../../../works/ai-agency/atlas.html?raw";
export const GET = () => new Response(atlas, { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": 'attachment; filename="AI_Agency_Atlas_v0.16.html"' } });
