import { App } from "@recount/app-ui";
import type { AppHost } from "@recount/app-ui/host";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { desktopDailyReview } from "./daily-review.ts";
import { desktopRecordedActivity } from "./recorded-activity.ts";
import { desktopWorkSuggestions } from "./work-suggestions.ts";

const host: AppHost = {
  workSuggestions: {
    kind: "supported",
    operations: desktopWorkSuggestions,
  },
  dailyReview: {
    kind: "supported",
    operations: desktopDailyReview,
  },
  recordedActivity: {
    kind: "supported",
    operations: desktopRecordedActivity,
  },
};

const rootElement = document.querySelector("#root");

if (rootElement && !rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <App host={host} />
    </StrictMode>
  );
}
