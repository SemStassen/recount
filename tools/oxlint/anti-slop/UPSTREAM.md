# Anti-slop provenance

Source: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), bundled by the `install-anti-slop` skill.

The exact upstream commit is unknown. The recoverable pristine skill snapshot is identified in the repository's `skills-lock.json` by computed hash `4031728fbe75bdcad6ee3208fd52b5d66e167b056fefee1fa9758e9a6cb9c0c8`.

The generic rules come from the `ultracite/oxlint/anti-slop` preset, which bundles them. Only the Effect plugin is vendored, at `tools/oxlint/anti-slop/effect/index.ts`.

Intentional local configuration:

- `no-manual-tag-comparison` and `no-manual-tagged-construction` are the only Effect rules kept. `no-manual-effect-error-tag` and `prefer-effect-match` are removed: `effecttsgo/catch-all-tag-dispatch-to-catch-tag` and `eslint/no-nested-ternary` report the same code. `no-service-constructor-imports` is removed: it matched any `make*` name, while exporting a service's `make` next to its `layer` is idiomatic Effect. `recount/no-service-params` guards the actual misuse, passing a service as a parameter.
- The generic `no-shape-in-symbol-names` rule is off: a service's `XShape` interface is the repository convention (`recount/service-shape-interface`).
- The plugin source is excluded from Vite+ linting and formatting.
