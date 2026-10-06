import { App } from "@recount/interface";
import type { AppPlatform } from "@recount/interface/platform";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { applicationRecordedActivity } from "./recorded-activity.ts";
import { applicationWorkSuggestions } from "./work-suggestions.ts";

const platform: AppPlatform = {
  workSuggestions: {
    kind: "supported",
    operations: applicationWorkSuggestions,
  },
  recordedActivity: {
    kind: "supported",
    operations: applicationRecordedActivity,
  },
};

const rootElement = document.querySelector("#root");

if (rootElement && !rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <App platform={platform} />
    </StrictMode>
  );
}
