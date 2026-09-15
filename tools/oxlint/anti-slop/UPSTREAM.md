# Anti-slop provenance

Source: [dmmulroy/anti-slop](https://github.com/dmmulroy/anti-slop), bundled by the `install-anti-slop` skill.

The exact upstream commit is unknown. The recoverable pristine skill snapshot is identified in the repository's `skills-lock.json` by computed hash `4031728fbe75bdcad6ee3208fd52b5d66e167b056fefee1fa9758e9a6cb9c0c8`.

Installed plugin paths:

- `tools/oxlint/anti-slop/index.ts`
- `tools/oxlint/anti-slop/effect/index.ts`

Intentional local configuration:

- All generic rules are enabled at error severity.
- All Effect rules are enabled because this repository directly depends on `effect`.
- The plugin source is excluded from Vite+ linting and formatting.
- Package-alias imports are not covered by the Effect service-constructor rule; relative project imports are covered.

The nested `vendor/eslint-stylistic/UPSTREAM.md` records the separate source revision and adaptations for the vendored readability implementation. Preserve it and its adjacent `LICENSE` when updating this installation.
