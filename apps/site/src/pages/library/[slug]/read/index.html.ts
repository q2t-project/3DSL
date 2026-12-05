import atlas from "../../../../works/academic-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { getAcademicAtlasPaths } from "../../../../lib/academicAtlas";

export function getStaticPaths() {
  return getAcademicAtlasPaths();
}

export const GET = () => new Response(withReaderLegend(atlas, "26112201"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
