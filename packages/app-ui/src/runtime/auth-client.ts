import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import {
  emailOTPClient,
  inferAdditionalFields,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { env } from "#env.ts";

export const authClient = createAuthClient({
  baseURL: env.VITE_BACKEND_URL,
  plugins: [
    emailOTPClient(),
    oauthProviderClient(),
    inferAdditionalFields({
      session: {
        lastActiveWorkspaceId: {
          type: "string",
          required: false,
          input: false,
        },
      },
    }),
  ],
});
