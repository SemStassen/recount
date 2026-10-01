import { App } from "@recount/interface";
import type { AppPlatform } from "@recount/interface/platform";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { desktopScreenObservation } from "./screen-observation.ts";

const platform: AppPlatform = {
  screenObservation: {
    kind: "supported",
    operations: desktopScreenObservation,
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
