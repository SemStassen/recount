import * as stylex from "@stylexjs/stylex";

/**
 * Measurements shared by the workspace layout, the sidebar and the page
 * header. The pinned sidebar toggle derives its position from these, so it
 * stays aligned with both headers when any of them change.
 */
export const $appShell = stylex.defineConsts({
  pageMargin: "8px",
  headerHeight: "40px",
  headerPaddingInline: "8px",
  sidebarWidth: "244px",
} as const);
