import * as stylex from "@stylexjs/stylex";

export const iconStyles = stylex.create({
  small: {
    width: 14,
    height: 14,
  },
});

export const a11yStyles = stylex.create({
  visuallyHidden: {
    position: "absolute",
    width: 1,
    height: 1,
    padding: 0,
    margin: -1,
    overflow: "hidden",
    clipPath: "inset(50%)",
    whiteSpace: "nowrap",
    borderWidth: 0,
  },
});
