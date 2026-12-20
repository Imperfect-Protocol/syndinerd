# wasmer-npm-script

## Goal

Add a single `npm run wasmer` script that bundles the app for Wasmer and
launches it locally.

## Expected result

`app/package.json` gets:

```json
"wasmer": "npm run bundle-wasmer && cd .next-bundle && wasmer run --net ."
```

and `app/README.md` documents `npm run wasmer` as the one-step Wasmer command.

## Likely files

- `app/package.json`
- `app/README.md`
