import {
  emailOTPClient,
  inferAdditionalFields,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

import { env } from "#/env.ts";

export const authClient = createAuthClient({
  baseURL: env.VITE_SERVER_URL,
  sessionOptions: {
    refetchInterval: 0,
    refetchOnWindowFocus: true,
    refetchWhenOffline: false,
  },
  plugins: [
    emailOTPClient(),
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
