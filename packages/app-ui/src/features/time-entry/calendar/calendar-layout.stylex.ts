import * as stylex from "@stylexjs/stylex";

export const $calendarLayout = stylex.defineConsts({
  timeAxisWidth: "72px",
  offsetFontSize: "9px",
});

// The order of the pieces inside a lane. Each lane is its own stacking context.
export const $calendarLayer = stylex.defineConsts({
  raisedEntry: 2,
  preview: 3,
  nowIndicator: 3,
  resizeHandle: 4,
});
