# StyleX component style composition

## Finding

StyleX recommends accepting generated styles through a component prop and applying them at the DOM boundary with `stylex.props(localStyles, passedStyles)`. The passed style is normally last, so it overrides local styles. The prop name is arbitrary.

For Base UI wrappers, `style` is already a Base UI inline-style prop. `xstyle` is therefore a suitable project-specific name for the StyleX-generated style prop.

## Sources

- [StyleX: Using styles — Styles as props](https://github.com/facebook/stylex/blob/main/packages/docs/content/docs/learn/styling-ui/using-styles.mdx): shows `<CustomComponent style={styles.base} />`, then `stylex.props(styles.base, style)`. It explicitly says the `style` prop name is arbitrary.
- [StyleX: StyleXStyles type](https://github.com/facebook/stylex/blob/main/packages/docs/content/docs/api/types/StyleXStyles.mdx): describes `StyleXStyles` as the type for generated StyleX styles, including nested arrays and falsy values.
