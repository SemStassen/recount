# Anti-slop Effect provenance

Sources:

- [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop) (MIT), bundled by the `install-anti-slop` skill (snapshot hash `4031728fbe75bdcad6ee3208fd52b5d66e167b056fefee1fa9758e9a6cb9c0c8` in `skills-lock.json`), for `no-manual-tag-comparison`, `no-manual-tagged-construction` and `shared/tagged-values.ts`.
- [K-Mistele/anti-slop](https://github.com/K-Mistele/anti-slop) at `b7c1619b4d51b4815e89ba3700a975a6ec54b8c3` (MIT), for `no-manual-tagged-type`, `prefer-tagged-error-handling`, `require-cause-when-narrowing`, `require-operation-span` and `shared/effect-modules.ts`.

The generic `anti-slop/*` rules come from the `ultracite/oxlint/anti-slop` preset, which bundles them. Only the Effect plugin is vendored here, at `tools/oxlint/anti-slop-effect/index.ts`.

Intentional local configuration:

- Kept Effect rules: `no-manual-tag-comparison`, `no-manual-tagged-construction`, `no-manual-tagged-type`, `prefer-tagged-error-handling`, `require-cause-when-narrowing`, and `require-operation-span`.
- Omitted Effect rules: `no-manual-effect-error-tag` and `prefer-effect-match` duplicate `effecttsgo/catch-all-tag-dispatch-to-catch-tag` and `eslint/no-nested-ternary`. `no-service-constructor-imports` matched any `make*` name, while exporting a service's `make` next to its `layer` is idiomatic Effect; `recount/no-service-params` guards passing a service as a parameter.
- Diagnostic messages state what failed, why it matters, and `Fix:` with concrete code.
- The generic `no-shape-in-symbol-names` rule is off in `tools/oxlint/config.ts`: a service's `XShape` interface is the repository convention (`recount/service-shape-interface`).
- The plugin source is excluded from Vite+ linting and formatting.
