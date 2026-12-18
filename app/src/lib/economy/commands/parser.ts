/** Command-text parsing: normalise the raw text and resolve the asset
 *  name through the building registry. */
export { findAsset } from "../../../buildings/registry";

export function normalize(text: string): string {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}
