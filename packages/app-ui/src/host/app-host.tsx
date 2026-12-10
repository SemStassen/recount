import { createContext, use } from "react";
import type { ReactNode } from "react";

import type { AgentActivity } from "./agent-activity.ts";
import type { DailyReview } from "./daily-review.ts";
import type { RecordedActivity } from "./recorded-activity.ts";
import type { WorkSuggestions } from "./work-suggestions.ts";

export interface AppHost {
  readonly platform: "web" | "desktop";
  readonly agentActivity:
    | { readonly kind: "unsupported" }
    | { readonly kind: "supported"; readonly operations: AgentActivity };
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

interface AppHostProviderProps {
  readonly host: AppHost;
  readonly children: ReactNode;
}

export function AppHostProvider({ host, children }: AppHostProviderProps) {
  return <AppHostContext value={host}>{children}</AppHostContext>;
}

export const useAppHost = (): AppHost => {
  const host = use(AppHostContext);

  if (host === null) {
    throw new Error("The app host has not been provided.");
  }

  return host;
};
