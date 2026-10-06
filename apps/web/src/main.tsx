import { App } from "@recount/interface";
import type { AppPlatform } from "@recount/interface/platform";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

const platform: AppPlatform = {
  workSuggestions: { kind: "unsupported" },
  recordedActivity: { kind: "unsupported" },
};

const rootElement = document.querySelector("#root");

if (rootElement && !rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <App platform={platform} />
    </StrictMode>
  );
}
