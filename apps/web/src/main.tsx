import { App } from "@recount/interface";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

import { host } from "./platform/host.ts";

const rootElement = document.querySelector("#root");

if (rootElement && !rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <App host={host} />
    </StrictMode>
  );
}
