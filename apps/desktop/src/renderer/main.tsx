import { App, appRootOptions } from "@recount/app-ui";
import type { AppHost } from "@recount/app-ui/host";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { desktopDailyReview } from "./daily-review.ts";
import { desktopRecordedActivity } from "./recorded-activity.ts";
import { desktopWorkSuggestions } from "./work-suggestions.ts";

const host: AppHost = {
  platform: "desktop",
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

if (rootElement?.innerHTML === "") {
  ReactDOM.createRoot(rootElement, appRootOptions).render(
    <StrictMode>
      <App host={host} />
    </StrictMode>
  );
}
