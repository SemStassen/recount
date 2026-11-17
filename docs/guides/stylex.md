# StyleX

For StyleX work, follow the [official Style Authoring Guide](https://stylexjs.com/docs/llm-resources#style-authoring-guide).

Project rules:

- Define styles with `stylex.create` and apply them with `stylex.props`.
- Prefer longhand properties and single-value shorthands.
- Put conditions, media queries, and pseudo-classes inside their property values.
- Use `null` to unset a property.
- Name a style for its element, then its state: `indicator`, `indicatorOverspent`, `remainingOverspent`. Delete a style when its element goes.
- Use `defineConsts` for shared static values and `defineVars` for themeable values.
- Write each color token as a `light-dark(light, dark)` pair. Dark mode is the `color-scheme` on `<html>`, not a theme class. Thus the page has the correct colors before React mounts.
- Do not combine `className` or inline `style` with a `stylex.props` spread on the same element.

Motion:

- Use `$duration` and `$easing` from `@recount/ui/tokens.stylex` for each CSS transition.
- Use `motionTransitions` from `@recount/ui/motion` for `motion` animations.
- Animate state changes (hover, color, size) with StyleX transitions. Use the `motion` package only for elements that mount or unmount, or that need springs, gestures, or layout animation.
- Do not handle reduced motion per component. A global rule in `packages/app-ui/src/index.css` covers CSS transitions and animations. `MotionConfig` in `main.tsx` covers `motion`.
