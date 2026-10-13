import { HttpUrlString } from "@recount/kernel";
import { Schema } from "effect";

export const backendUrlName = "VITE_BACKEND_URL";

export const BackendConfig = Schema.Struct({
  [backendUrlName]: HttpUrlString,
});
