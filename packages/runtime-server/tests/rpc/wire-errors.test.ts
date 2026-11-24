import { describe, expect, it } from "@effect/vitest";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { SupportMessage } from "@recount/domain/support";
import { AuthorizationError, TooManyRequestsError } from "@recount/kernel";
import { Effect, Layer, Logger, Redacted, Schema } from "effect";
import { HttpApiError } from "effect/http-api";

import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";
import { FileStorage } from "#file-storage";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { serverErrorReporterLayer } from "../../src/http/error-reporter.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const ownerClient = Effect.fnUntraced(function* () {
  const workspace = yield* seedWorkspace();

  const { user } = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "owner",
  });

  return {
    client: yield* appRpcClientAs(user),
    options: inWorkspace(workspace.id),
  };
});

describe("errors on the wire", () => {
  it.effect("turns a refused rate limit into TooManyRequestsError", () =>
    Effect.gen(function* () {
      const { client, options } = yield* ownerClient();

      const error = yield* client["support/SendSupportMessage"](
        { input: { message: SupportMessage.make("Help") } },
        options
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(TooManyRequestsError);
    }).pipe(
      Effect.scoped,
      Effect.provideService(
        RateLimits,
        RateLimits.of({ allows: () => Effect.succeed(false) })
      ),
      Effect.provide(pgliteRuntimeTestLayer)
    )
  );

  it.effect(
    "returns AuthorizationError with its permission when a member's role lacks it",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const { user } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const client = yield* appRpcClientAs(user);

        const error = yield* client["billing/get"](
          undefined,
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(error).toStrictEqual(
          new AuthorizationError({ permission: "viewRates" })
        );
      }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "returns ProviderCredentialsRejectedError on import/apply-integration when the stored Linear key is revoked",
    () => {
      let isRevoked = false;

      return Effect.gen(function* () {
        const { client, options } = yield* ownerClient();

        const integration = yield* client["integration/ConnectIntegration"](
          {
            input: {
              credentials: {
                provider: "linear",
                secrets: { apiKey: Redacted.make("linear-token") },
              },
            },
          },
          options
        );

        isRevoked = true;

        const error = yield* client["import/ApplyIntegrationImport"](
          { input: { id: integration.id } },
          options
        ).pipe(Effect.flip);

        expect(error).toStrictEqual(
          new ProviderCredentialsRejectedError({ provider: "linear" })
        );
      }).pipe(
        Effect.scoped,
        Effect.provide([
          Encryption.layer({
            key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
          }),
          Layer.succeed(
            LinearApiClient,
            LinearApiClient.of(() => ({
              getOrganization: isRevoked
                ? Effect.fail(
                    new ProviderCredentialsRejectedError({ provider: "linear" })
                  )
                : Effect.succeed({ id: "linear-org-1" }),
              listActiveProjects: isRevoked
                ? Effect.fail(
                    new ProviderCredentialsRejectedError({ provider: "linear" })
                  )
                : Effect.succeed([]),
            }))
          ),
        ]),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );

  it.effect(
    "logs a defect and answers only InternalServerError, without its detail",
    () => {
      const defect = new Error("private storage failure");
      const messages: Array<unknown> = [];

      return Effect.gen(function* () {
        const { client, options } = yield* ownerClient();

        const error = yield* client["file/CreateFile"](
          { input: { contentType: "image/png" } },
          options
        ).pipe(Effect.flip);

        expect(error).toBeInstanceOf(HttpApiError.InternalServerError);
        expect(JSON.stringify(error)).not.toContain(defect.message);
        expect(messages).toContainEqual(["RPC request failed", defect]);
      }).pipe(
        Effect.scoped,
        Effect.provideService(
          FileStorage,
          FileStorage.of({
            createSignedUploadUrl: () => Effect.die(defect),
            get: () => Effect.die(defect),
          })
        ),
        Effect.provide([
          pgliteRuntimeTestLayer,
          Logger.layer(
            [
              Logger.make(({ message }) => {
                messages.push(message);
              }),
            ],
            { mergeWithExisting: false }
          ),
        ])
      );
    }
  );

  it.effect(
    "does not log typed refusals through serverErrorReporterLayer, only real defects",
    () => {
      const rpcDefect = new Error("private storage failure");
      const unhandledDefect = new Error("unhandled crash");
      const errorMessages: Array<unknown> = [];

      return Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const { user: member } = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const memberClient = yield* appRpcClientAs(member);
        const { client: owner, options: ownerOptions } = yield* ownerClient();

        const authError = yield* memberClient["billing/get"](
          undefined,
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(authError).toBeInstanceOf(AuthorizationError);

        const rateError = yield* owner["support/SendSupportMessage"](
          { input: { message: SupportMessage.make("Help") } },
          ownerOptions
        ).pipe(Effect.flip);

        expect(rateError).toBeInstanceOf(TooManyRequestsError);

        expect(errorMessages).toStrictEqual([]);

        const rpcError = yield* owner["file/CreateFile"](
          { input: { contentType: "image/png" } },
          ownerOptions
        ).pipe(Effect.flip);

        expect(rpcError).toBeInstanceOf(HttpApiError.InternalServerError);
        expect(errorMessages).toStrictEqual([
          ["RPC request failed", rpcDefect],
        ]);

        yield* Effect.die(unhandledDefect).pipe(
          Effect.withErrorReporting,
          Effect.exit
        );

        const BackendFailureLog = Schema.Tuple([
          Schema.Literal("Backend failure"),
          Schema.Struct({ error: Schema.Unknown }),
        ]);

        expect(errorMessages).toHaveLength(2);
        expect(Schema.is(BackendFailureLog)(errorMessages[1])).toBe(true);
      }).pipe(
        Effect.scoped,
        Effect.provideService(
          RateLimits,
          RateLimits.of({ allows: () => Effect.succeed(false) })
        ),
        Effect.provideService(
          FileStorage,
          FileStorage.of({
            createSignedUploadUrl: () => Effect.die(rpcDefect),
            get: () => Effect.die(rpcDefect),
          })
        ),
        Effect.provide([
          serverErrorReporterLayer,
          pgliteRuntimeTestLayer,
          Logger.layer(
            [
              Logger.make(({ logLevel, message }) => {
                if (logLevel === "Error") {
                  errorMessages.push(message);
                }
              }),
            ],
            { mergeWithExisting: false }
          ),
        ])
      );
    }
  );
});
