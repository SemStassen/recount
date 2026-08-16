import { App } from "@recount/interface";
import { StrictMode } from "react";
import ReactDOM from "react-dom/client";

const rootElement = document.querySelector("#root");

if (rootElement && !rootElement.innerHTML) {
  ReactDOM.createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
