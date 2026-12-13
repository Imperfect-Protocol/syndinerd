// Lets plain `node --experimental-strip-types` run the app's modules:
// resolves the Next.js `@/` root alias and fills in the extension Node's
// ESM resolver insists on. Test-only; the app itself never loads this.

import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);
const EXTENSIONS = [".ts", ".tsx", ".mts", ".mjs", ".js", ".json"];

function withExtension(url) {
  if (/\.[cm]?[jt]sx?$/.test(url.pathname)) return url;
  for (const ext of EXTENSIONS) {
    const candidate = new URL(url.href + ext);
    if (existsSync(fileURLToPath(candidate))) return candidate;
  }
  for (const ext of EXTENSIONS.slice(0, 5)) {
    const candidate = new URL(`${url.href}/index${ext}`);
    if (existsSync(fileURLToPath(candidate))) return candidate;
  }
  return url;
}

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    return next(withExtension(new URL(specifier.slice(2), SRC)).href, context);
  }
  if (specifier.startsWith(".") && context.parentURL) {
    return next(withExtension(new URL(specifier, context.parentURL)).href, context);
  }
  return next(specifier, context);
}
