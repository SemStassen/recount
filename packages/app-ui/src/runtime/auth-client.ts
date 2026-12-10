import { oauthProviderClient } from "@better-auth/oauth-provider/client";
import {
  emailOTPClient,
  inferAdditionalFields,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { BetterFetchResponse } from "better-auth/react";
import { Context, Effect, Layer, Schema } from "effect";

import { env } from "#env.ts";

const authClient = createAuthClient({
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

export class AuthClientError extends Schema.TaggedError<AuthClientError>()(
  "AuthClientError",
  {
    code: Schema.optional(Schema.String),
    cause: Schema.Unknown,
  }
) {}

export class AuthTransportError extends Schema.TaggedError<AuthTransportError>()(
  "AuthTransportError",
  { cause: Schema.Unknown }
) {}

export class AuthClient extends Context.Service<AuthClient>()(
  "@recount/app-ui/AuthClient",
  {
    make: Effect.succeed({
      use: Effect.fn("AuthClient.use")(
        <A>(
          fn: (
            client: typeof authClient
          ) => Promise<BetterFetchResponse<A, { code?: string | undefined }>>
        ): Effect.Effect<
          Extract<BetterFetchResponse<A>, { error: null }>,
          AuthClientError | AuthTransportError
        > =>
          Effect.gen(function* () {
            // Better Fetch resolves error responses too, so a rejection means no response arrived.
            const response = yield* Effect.tryPromise({
              try: async () => await fn(authClient),
              catch: (cause) => new AuthTransportError({ cause }),
            });

            if (response.error !== null) {
              return yield* new AuthClientError({
                code: response.error.code,
                cause: response.error,
              });
            }

            return response;
          })
      ),
    }),
  }
) {
  static readonly layer = Layer.effect(AuthClient, AuthClient.make);
}
