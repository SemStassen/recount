import { useSyncExternalStore } from "react";

import { isMobileViewport, mobileMediaQuery } from "#lib/is-mobile-viewport.ts";

export function useIsMobile(): boolean {
  return useSyncExternalStore((onChange) => {
    const mediaQueryList = window.matchMedia(mobileMediaQuery);
    mediaQueryList.addEventListener("change", onChange);

    return () => {
      mediaQueryList.removeEventListener("change", onChange);
    };
  }, isMobileViewport);
}
