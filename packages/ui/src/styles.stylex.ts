import * as stylex from "@stylexjs/stylex";

export const iconStyles = stylex.create({
  small: {
    height: 14,
    width: 14,
  },
});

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
