# Style naming rules

- Use `root` for the component’s outermost element. For your button, prefer `styles.root` over `styles.base`.
- Name internal elements by role: `icon`, `label`, `content`, `actions`, `indicator`.
- Prefix nested parts when ambiguous: `itemIcon`, `itemLabel`, `triggerIcon`.
- Group variants by category; keys can match the public prop values:
  - `variantStyles.primary`
  - `sizeStyles.md`
- Keep pseudo-states inside the relevant style: `:hover`, `:focus-visible`, `:disabled`.
- Use `is…` or `has…` only for states applied conditionally: `isLoading`, `hasIcon`.
- Avoid names based on HTML, CSS, position, or appearance: `div`, `flex`, `left`, `blue`.
- Use infrastructure names precisely: `trigger`, `content`, `backdrop`, `positioner`, `viewport`.
- Keep names local; don’t repeat the component name inside its own style definitions.
- Let each component own its internal spacing and layout.

For your button:

```tsx
const styles = stylex.create({
  root: {
    // Shared button styles
  },
});

const variantStyles = stylex.create({
  primary: {},
  secondary: {},
});

const sizeStyles = stylex.create({
  md: {},
  xl: {},
});
```

General pattern:

```text
styles.root
styles.<semanticPart>
<category>Styles.<publicPropValue>
styles.is<State>
styles.has<Part>
```
