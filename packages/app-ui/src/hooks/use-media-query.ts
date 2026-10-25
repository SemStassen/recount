import { $breakpoint } from "@recount/ui/tokens.stylex";
import { useSyncExternalStore } from "react";

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mediaQueryList = window.matchMedia(query);
      mediaQueryList.addEventListener("change", onChange);

      return () => {
        mediaQueryList.removeEventListener("change", onChange);
      };
    },
    () => window.matchMedia(query).matches
  );
}

export function useIsMobile(): boolean {
  return useMediaQuery($breakpoint.mobile.slice("@media ".length));
}
