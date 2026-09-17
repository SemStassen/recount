import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { ScreenObservation } from "./screen-observation.ts";

/** Browser-safe capabilities supplied by the application host. */
export interface AppPlatform {
  readonly screenObservation:
    | { readonly kind: "unsupported" }
    | {
        readonly kind: "supported";
        readonly operations: ScreenObservation;
      };
}

const AppPlatformContext = createContext<AppPlatform | null>(null);

export function AppPlatformProvider({
  platform,
  children,
}: {
  readonly platform: AppPlatform;
  readonly children: ReactNode;
}) {
  return <AppPlatformContext value={platform}>{children}</AppPlatformContext>;
}

export const useAppPlatform = (): AppPlatform => {
  const platform = useContext(AppPlatformContext);

  if (platform === null) {
    throw new Error("The app platform has not been provided.");
  }

  return platform;
};
