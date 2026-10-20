import * as stylex from "@stylexjs/stylex";

/**
 * The page header's measurements. Sidebar headers match its height and the
 * pinned sidebar toggle centers on it, so they stay aligned when these change.
 */
export const $appPageHeader = stylex.defineConsts({
  height: "40px",
  paddingInline: "8px",
} as const);

export const $appPage = stylex.defineVars({
  /** Extra room before the header's content, for something a layout pins over it. */
  headerInsetStart: "0px",
});
