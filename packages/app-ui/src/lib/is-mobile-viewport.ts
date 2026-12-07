import { $breakpoint } from "@recount/ui/tokens.stylex";

export const mobileMediaQuery = $breakpoint.mobile.slice("@media ".length);

export const isMobileViewport = (): boolean =>
  window.matchMedia(mobileMediaQuery).matches;
