import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { DailyReview } from "./daily-review.ts";
import type { RecordedActivity } from "./recorded-activity.ts";
import type { WorkSuggestions } from "./work-suggestions.ts";

/** Browser-safe capabilities supplied by the application host. */
export interface AppHost {
  readonly workSuggestions:
    | { readonly kind: "unsupported" }
    | { readonly kind: "supported"; readonly operations: WorkSuggestions };
  readonly dailyReview:
    | { readonly kind: "unsupported" }
    | { readonly kind: "supported"; readonly operations: DailyReview };
  readonly recordedActivity:
    | { readonly kind: "unsupported" }
    | {
        readonly kind: "supported";
        readonly operations: RecordedActivity;
      };
}

const AppHostContext = createContext<AppHost | null>(null);

export function AppHostProvider({
  host,
  children,
}: {
  readonly host: AppHost;
  readonly children: ReactNode;
}) {
  return <AppHostContext value={host}>{children}</AppHostContext>;
}

export const useAppHost = (): AppHost => {
  const host = useContext(AppHostContext);

  if (host === null) {
    throw new Error("The app host has not been provided.");
  }

  return host;
};
