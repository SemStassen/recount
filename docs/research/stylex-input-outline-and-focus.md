# StyleX input outline and focus states

## Question

Should Recount replace the `outline` shorthand in `Input` and `InputGroup`, and should an input group use `:focus-within` or preserve the input's `:focus-visible` behavior?

## Findings

### Outline declarations

The StyleX LLM authoring guide says to use longhand properties rather than multi-value shorthands. Recount now uses longhands instead of the former multi-value `outline` shorthand:

```ts
outlineColor: {
  default: "transparent",
  ":focus-visible": colorVars.ring,
},
outlineStyle: "solid",
outlineWidth: {
  default: 0,
  ":focus-visible": 1,
},
```

For the group, replace `:focus-visible` with its chosen group selector. A zero-width, transparent outline reserves no visible ring until the focus condition applies.

### Focus selector behavior

`:focus-visible` matches only when the user agent decides focus should be visibly indicated. The CSS Selectors specification gives keyboard interaction and text-entry controls as examples, but says user agents choose the heuristics.

`:focus-within` matches an element whenever it, or any flat-tree descendant, matches `:focus`. Therefore it will show the group ring for pointer focus as well as keyboard focus. This is a behavior change from a standalone input ring that only uses `:focus-visible`.

To preserve keyboard-only behavior on the group root, StyleX provides `stylex.when.descendant(":focus-visible")`. This is a lookahead selector implemented with CSS `:has()`, and the observed `InputGroupInput` must receive `stylex.defaultMarker()`. StyleX documents that this relies on `:has()` support.

Choose `:focus-within` when a composite control should always show which control is active. Choose `when.descendant(":focus-visible")` when matching the standalone input's keyboard-oriented focus indication matters more.

### Placement of `unstyled`

There are no current callers of `Input` with `variant="unstyled"`. `InputGroupInput` was its only use, so the reset is now group-local instead of a public `Input` variant:

```ts
const styles = stylex.create({
  input: {
    borderWidth: 0,
    outline: "none",
  },
});
```

The group input still needs that reset: rendering the Base UI input primitive directly does not apply Recount's default control styles, so browser-native border and focus styles must be explicitly suppressed. Add a shared variant later only if another composite control needs the same reset.

## Sources

- [StyleX LLM authoring guide](https://stylexjs.com/docs/llm-resources) — longhand and single-value shorthand recommendation.
- [StyleX `when` API](https://github.com/facebook/stylex/blob/main/packages/docs/content/docs/api/javascript/when.mdx) — `when.descendant`, markers, and `:has()` dependency.
- [CSS Selectors Level 4 — `:focus-visible`](https://w3c.github.io/csswg-drafts/selectors-4/#the-focus-visible-pseudo) — focus-indication heuristics.
- [CSS Selectors Level 4 — `:focus-within`](https://w3c.github.io/csswg-drafts/selectors-4/#the-focus-within-pseudo) — descendant focus matching semantics.
