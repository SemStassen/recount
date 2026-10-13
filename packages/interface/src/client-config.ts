import { Schema } from "effect";

import { PostHogConfig } from "./lib/integrations/posthog-config.ts";
import { BackendConfig } from "./lib/services/backend-config.ts";

export { PostHogConfig } from "./lib/integrations/posthog-config.ts";

export {
  BackendConfig,
  backendUrlName,
} from "./lib/services/backend-config.ts";

export const ClientConfig = Schema.Struct({
  ...BackendConfig.fields,
  ...PostHogConfig.fields,
});
