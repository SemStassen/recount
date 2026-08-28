# StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

Project rules:

- Define styles with `stylex.create` and apply them with `stylex.props`.
- Prefer longhand properties and single-value shorthands.
- Put conditions, media queries, and pseudo-classes inside their property values.
- Use `null` to unset a property.
- Use `defineConsts` for shared static values and `defineVars` for themeable values.
- Do not combine `className` or inline `style` with a `stylex.props` spread on the same element.
