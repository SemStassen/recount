# Anti-slop provenance

Source: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), bundled by the `install-anti-slop` skill.

The exact upstream commit is unknown. The recoverable pristine skill snapshot is identified in the repository's `skills-lock.json` by computed hash `4031728fbe75bdcad6ee3208fd52b5d66e167b056fefee1fa9758e9a6cb9c0c8`.

Installed plugin paths:

- `tools/oxlint/anti-slop/index.ts`
- `tools/oxlint/anti-slop/effect/index.ts`

Intentional local configuration:

- All generic rules are enabled at error severity.
- `no-manual-effect-error-tag` and `prefer-effect-match` are off: `effecttsgo/catch-all-tag-dispatch-to-catch-tag` and `eslint/no-nested-ternary` report the same code.
- All Effect rules are enabled because this repository directly depends on `effect`, except `no-service-constructor-imports`, which is removed: it matched any `make*` name, while exporting a service's `make` next to its `layer` is idiomatic Effect. `recount/no-service-params` guards the actual misuse, passing a service as a parameter.
- The plugin source is excluded from Vite+ linting and formatting.

The nested `vendor/eslint-stylistic/UPSTREAM.md` records the separate source revision and adaptations for the vendored readability implementation. Preserve it and its adjacent `LICENSE` when updating this installation.
