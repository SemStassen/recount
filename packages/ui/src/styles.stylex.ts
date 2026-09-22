import * as stylex from "@stylexjs/stylex";

export const a11yStyles = stylex.create({
  visuallyHidden: {
    margin: -1,
    padding: 0,
    borderWidth: 0,
    overflow: "hidden",
    clipPath: "inset(50%)",
    position: "absolute",
    whiteSpace: "nowrap",
    height: 1,
    width: 1,
  },
});

export const motionStyles = stylex.create({
  reducedMotion: {
    animationDuration: {
      default: null,
      "@media (prefers-reduced-motion: reduce)": "0.01ms",
    },
    animationIterationCount: {
      default: null,
      "@media (prefers-reduced-motion: reduce)": 1,
    },
    transitionDuration: {
      default: null,
      "@media (prefers-reduced-motion: reduce)": "0.01ms",
    },
  },
});
