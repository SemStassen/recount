import {
  $breakpoint,
  $controlHeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";

/** The gap around the page frame, which sidebars also keep from the window edge. */
export const $appShell = stylex.defineConsts({
  margin: "8px",
} as const);

export const $appShellVars = stylex.defineVars({
  /**
   * Room the page header keeps for the pinned sidebar toggle while the sidebar is open.
   * On mobile every sidebar is a sheet, so the toggle still sits over the header.
   */
  openSidebarToggleRoom: {
    default: "0px",
    [$breakpoint.mobile]: `calc(${$controlHeight.sm} + ${$spacing[3]})`,
  },
});
