import { describe, expect, it } from "@effect/vitest";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { SupportMessage } from "@recount/domain/support";
import {
  AuthorizationError,
  CommandId,
  generateUuid,
  TooManyRequestsError,
} from "@recount/kernel";
import { AppRpcs } from "@recount/protocol/rpc";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { Cause, Effect, Exit, Layer, Logger, Redacted, Schema } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";
import { HttpApiError } from "effect/http-api";
import {
  Rpc,
  RpcClient,
  RpcGroup,
  RpcSerialization,
  RpcServer,
} from "effect/rpc";
import type { RpcGroup as RpcGroupNamespace } from "effect/rpc";

import { WorkspaceActorResolver } from "#auth";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { FileUrls } from "#capabilities/file";
import { Encryption } from "#encryption";
import { statelessCapabilitiesLayer } from "#execution";
import { FileStorage } from "#file-storage";
import { RateLimits } from "#rate-limits";
import { appRpcHandlersLayer } from "#rpc";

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

      const error = yield* client["support/send-message"](
        { message: SupportMessage.make("Help") },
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
    "returns ProviderCredentialsRejectedError on import/ApplyIntegrationImport when the stored Linear key is revoked",
    () => {
      let isRevoked = false;

      return Effect.gen(function* () {
        const { client, options } = yield* ownerClient();

        const integration = yield* client["integration/ConnectIntegration"](
          {
            commandId: CommandId.make(generateUuid()),
            command: {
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
          {
            commandId: CommandId.make(generateUuid()),
            command: { integrationId: integration.id },
          },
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

      const entries: Array<{
        readonly message: unknown;
        readonly cause: Cause.Cause<unknown>;
      }> = [];

      return Effect.gen(function* () {
        const { client, options } = yield* ownerClient();

        const error = yield* client["file/CreateFile"](
          {
            commandId: CommandId.make(generateUuid()),
            command: { contentType: "image/png" },
          },
          options
        ).pipe(Effect.flip);

        expect(error).toBeInstanceOf(HttpApiError.InternalServerError);
        expect(JSON.stringify(error)).not.toContain(defect.message);
        expect(entries).toContainEqual(
          expect.objectContaining({
            message: ["RPC request failed"],
          })
        );
        expect(
          entries.some(
            ({ cause }) =>
              Cause.hasDies(cause) && Cause.squash(cause) === defect
          )
        ).toBe(true);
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
              Logger.make(({ message, cause }) => {
                entries.push({ message, cause });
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

      const errorEntries: Array<{
        readonly message: unknown;
        readonly cause: Cause.Cause<unknown>;
      }> = [];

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

        const rateError = yield* owner["support/send-message"](
          { message: SupportMessage.make("Help") },
          ownerOptions
        ).pipe(Effect.flip);

        expect(rateError).toBeInstanceOf(TooManyRequestsError);

        expect(errorEntries).toStrictEqual([]);

        const rpcError = yield* owner["file/CreateFile"](
          {
            commandId: CommandId.make(generateUuid()),
            command: { contentType: "image/png" },
          },
          ownerOptions
        ).pipe(Effect.flip);

        expect(rpcError).toBeInstanceOf(HttpApiError.InternalServerError);
        expect(errorEntries).toHaveLength(1);
        expect(errorEntries[0]?.message).toStrictEqual(["RPC request failed"]);
        expect(
          errorEntries[0] !== undefined &&
            Cause.hasDies(errorEntries[0].cause) &&
            Cause.squash(errorEntries[0].cause) === rpcDefect
        ).toBe(true);

        yield* Effect.die(unhandledDefect).pipe(
          Effect.withErrorReporting,
          Effect.exit
        );

        const BackendFailureLog = Schema.Tuple([
          Schema.Literal("Backend failure"),
          Schema.Struct({ error: Schema.Unknown }),
        ]);

        expect(errorEntries).toHaveLength(2);
        expect(Schema.is(BackendFailureLog)(errorEntries[1]?.message)).toBe(
          true
        );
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
              Logger.make(({ logLevel, message, cause }) => {
                if (logLevel === "Error") {
                  errorEntries.push({ message, cause });
                }
              }),
            ],
            { mergeWithExisting: false }
          ),
        ])
      );
    }
  );

  it.effect(
    "rejects a malformed RPC payload before authentication as an unlogged defect, not retryable InternalServerError",
    () => {
      let didRunSessionMiddleware = false;
      const errorMessages: Array<unknown> = [];

      class MalformedSyncPushRpcs extends RpcGroup.make(
        Rpc.make("sync/push", {
          payload: Schema.Struct({ commands: Schema.String }),
          success: Schema.Void,
          error: HttpApiError.InternalServerError,
        })
      ) {}

      const testServerLayer = RpcServer.layerHttp<
        RpcGroupNamespace.Rpcs<typeof AppRpcs>
      >({
        group: AppRpcs,
        path: "/rpc",
        protocol: "http",
      }).pipe(
        Layer.provide(RpcSerialization.layerNdjson),
        Layer.provide(
          Layer.merge(
            appRpcHandlersLayer,
            Layer.succeed(
              SessionRpcMiddleware,
              SessionRpcMiddleware.of(() =>
                Effect.sync(() => {
                  didRunSessionMiddleware = true;
                }).pipe(
                  Effect.andThen(Effect.die(new Error("Unreachable auth")))
                )
              )
            )
          ).pipe(
            Layer.provide(
              Layer.mergeAll(
                WorkspaceActorResolver.layer,
                FileUrls.layer({ baseUrl: "https://uploads.test" }),
                statelessCapabilitiesLayer
              )
            )
          )
        ),
        Layer.provide([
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

      return Effect.acquireUseRelease(
        Effect.sync(() =>
          HttpRouter.toWebHandler(testServerLayer, { disableLogger: true })
        ),
        ({ handler }) =>
          Effect.gen(function* () {
            const client = yield* RpcClient.make(MalformedSyncPushRpcs, {
              flatten: true,
            }).pipe(
              Effect.provide(
                RpcClient.layerProtocolHttp({
                  url: "http://localhost/rpc",
                }).pipe(
                  Layer.provide(
                    FetchHttpClient.layer.pipe(
                      Layer.provide(
                        Layer.succeed(
                          FetchHttpClient.Fetch,
                          async (input, init) =>
                            await handler(new Request(input, init))
                        )
                      )
                    )
                  ),
                  Layer.provide(RpcSerialization.layerNdjson)
                )
              )
            );

            const exit = yield* client("sync/push", {
              commands: "not-an-array",
            }).pipe(Effect.exit);

            expect(didRunSessionMiddleware).toBe(false);
            expect(errorMessages).toStrictEqual([]);
            expect(Exit.hasDies(exit)).toBe(true);
            expect(Exit.isFailure(exit) && Cause.pretty(exit.cause)).toContain(
              "Expected array"
            );
          }).pipe(Effect.scoped),
        ({ dispose }) =>
          Effect.promise(async () => {
            await dispose();
          })
      );
    }
  );
});
