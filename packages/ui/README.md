# Product-neutral UI primitives

`@recount/ui` owns reusable control behavior, accessibility/positioning anatomy, StyleX tokens, and generic layout conventions. Feature copy, actions, and outcomes belong in [interface](../interface/README.md). A primitive can compose portals and focus mechanics without becoming a product flow.

Start with [BaseProps and StyleXProps](src/base-props.ts), [tokens](src/tokens.stylex.ts), and the relevant [primitive](src/components). Public component subpaths are defined by the [manifest](package.json). Preserve the wrapped primitive's children contract unless local behavior requires a different one; keep styling separate from children policy.

Use [the frontend composition guide](../../docs/guides/frontend.md#composition-and-styling) and [StyleX rules](../../docs/guides/stylex.md). Dialog and popup anatomy stays here; complete repeated `App…` presentations and TanStack-aware tables stay in interface. Add a primitive when a concrete screen needs it.

This package has no separate test command. Verify interaction, focus, dismissal, and accessible names in the consuming feature, then run `vp check`; full verification is `vp run ready`.
