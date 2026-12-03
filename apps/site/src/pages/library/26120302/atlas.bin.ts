import atlas from "../../../works/company-law/atlas.html?raw";

// An opaque download keeps hosting-layer HTML transforms out of the saved work.
export const GET = () => new Response(atlas, {
  headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="Company_Law_1_38_0.html"',
  },
});
