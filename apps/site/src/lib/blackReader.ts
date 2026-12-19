import tokens from "../../../reconstruction/ssot/shared/site-tokens.css?raw";
import { withReaderTheme } from "./readerTheme.mjs";

// Applied only at the live reader routes, after the reading-state fingerprint.
export function withBlackReader(html: string, id: string) {
  return withReaderTheme(html, id, tokens);
}
