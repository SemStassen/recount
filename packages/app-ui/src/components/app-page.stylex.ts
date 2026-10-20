import * as stylex from "@stylexjs/stylex";

/**
 * Page measurements shared with the workspace layout and sidebar. The pinned
 * sidebar toggle derives its position from these, so it stays aligned with
 * the page header when any of them change.
 */
export const $appPage = stylex.defineConsts({
  margin: "8px",
  headerHeight: "40px",
  headerPaddingInline: "8px",
} as const);
