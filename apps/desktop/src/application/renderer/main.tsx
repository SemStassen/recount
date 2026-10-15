import { App } from "@recount/app-ui";
import type { AppHost } from "@recount/app-ui/host";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { applicationRecordedActivity } from "./recorded-activity.ts";
import { applicationWorkSuggestions } from "./work-suggestions.ts";

const host: AppHost = {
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
      <App host={host} />
    </StrictMode>
  );
}
