import { withBlackReader } from "../../../../lib/blackReader";
import atlas from "../../../../works/academic-atlas/atlas.html?raw";
import { withReaderLegend } from "../../../../lib/readerLegend";
import { withReaderState } from "../../../../lib/readerState";
import { getAcademicAtlasPaths } from "../../../../lib/academicAtlas";

export function getStaticPaths() {
  return getAcademicAtlasPaths();
}

const html = withReaderState(withReaderLegend(atlas, "26112201"), "26112201", atlas);
export const GET = () => new Response(withBlackReader(html, "26112201"), {
  headers: { "Content-Type": "text/html; charset=utf-8" },
});
