import { App } from "@recount/interface";
import type { InterfaceHost } from "@recount/interface/platform";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { screenObservationDesktop } from "./screen-observation/desktop-adapter.ts";

const host: InterfaceHost = {
  screenObservation: {
    kind: "supported",
    adapter: screenObservationDesktop,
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
