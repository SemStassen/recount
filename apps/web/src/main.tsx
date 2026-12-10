import { App, appRootOptions } from "@recount/app-ui";
import type { AppHost } from "@recount/app-ui/host";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

const host: AppHost = {
  platform: "web",
  agentActivity: { kind: "unsupported" },
  workSuggestions: { kind: "unsupported" },
  dailyReview: { kind: "unsupported" },
  recordedActivity: { kind: "unsupported" },
};

const rootElement = document.querySelector("#root");

if (rootElement?.innerHTML === "") {
  ReactDOM.createRoot(rootElement, appRootOptions).render(
    <StrictMode>
      <App host={host} />
    </StrictMode>
  );
}
