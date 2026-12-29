import { withReaderNavigation } from "../../../../lib/readerNavigation";
import atlas from "../../../../works/ai-agency/atlas.html?raw";
export const GET = () => new Response(withReaderNavigation(atlas, "26122003"), { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
