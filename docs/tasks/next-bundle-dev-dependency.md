# next-bundle-dev-dependency

## Goal

Stop `npm run bundle-wasmer` from prompting to install `next-bundle@1.0.0`
on every run.

## Cause

`package.json` ran `npx next-bundle`, but `next-bundle` was not declared in
`dependencies`/`devDependencies` or installed locally, so `npx` kept asking to
fetch it from the registry.

## Expected result

- `next-bundle@^1.0.0` is a devDependency and installed locally.
- The `bundle` script invokes the local binary (`next-bundle`), so
  `npm run bundle-wasmer` runs without an install prompt.

---

© 2026 Sadhbh Code, Imperfect Protocol, and contributors.
