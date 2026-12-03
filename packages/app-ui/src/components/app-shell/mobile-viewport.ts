import { $breakpoint } from "@recount/ui/tokens.stylex";
import { useSyncExternalStore } from "react";

const mobileMediaQuery = $breakpoint.mobile.slice("@media ".length);

export const isMobileViewport = (): boolean =>
  window.matchMedia(mobileMediaQuery).matches;

export function useIsMobileViewport(): boolean {
  return useSyncExternalStore((onChange) => {
    const mediaQueryList = window.matchMedia(mobileMediaQuery);
    mediaQueryList.addEventListener("change", onChange);

    return () => {
      mediaQueryList.removeEventListener("change", onChange);
    };
  }, isMobileViewport);
}
