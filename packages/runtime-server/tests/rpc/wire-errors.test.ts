import { describe, expect, it } from "@effect/vitest";
import { ProviderCredentialsRejectedError } from "@recount/domain/connector";
import { CreateFileCommand } from "@recount/domain/file";
import { ApplyIntegrationImportCommand } from "@recount/domain/import";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import {
  SendSupportMessageCommand,
  SupportMessage,
} from "@recount/domain/support";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import type { WorkspaceCommand } from "@recount/domain/sync";
import { AuthorizationError, TooManyRequestsError } from "@recount/kernel";
import type { CommandOutcome } from "@recount/protocol/rpc";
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

const asOwner = Effect.fnUntraced(function* () {
  const workspace = yield* seedWorkspace();

  const { user } = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "owner",
  });

  const client = yield* appRpcClientAs(user);

  return {
    push: (command: WorkspaceCommand) =>
      client["sync/push"](
        { commands: [WorkspaceCommandEnvelope.make({ command })] },
        inWorkspace(workspace.id)
      ).pipe(Effect.map(([outcome]) => outcome)),
  };
});

const rejectionOf = Effect.fnUntraced(function* (
  outcome: CommandOutcome | undefined
) {
  if (outcome?._tag !== "Rejected") {
    return yield* Effect.die(new Error("The Command was not rejected"));
  }

  return outcome.error;
});

describe("errors on the wire", () => {
  it.effect("turns a refused rate limit into TooManyRequestsError", () =>
    Effect.gen(function* () {
      const { push } = yield* asOwner();

      const error = yield* push(
        SendSupportMessageCommand.make({ message: SupportMessage.make("Help") })
      ).pipe(Effect.flatMap(rejectionOf));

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
    "rejects an Integration Import with ProviderCredentialsRejectedError when the stored Linear key is revoked",
    () => {
      let isRevoked = false;

      return Effect.gen(function* () {
        const { push } = yield* asOwner();

        const connect = ConnectIntegrationCommand.make({
          credentials: {
            provider: "linear",
            secrets: { apiKey: Redacted.make("linear-token") },
          },
        });

        yield* push(connect);

        isRevoked = true;

        const error = yield* push(
          ApplyIntegrationImportCommand.make({
            integrationId: connect.integrationId,
          })
        ).pipe(Effect.flatMap(rejectionOf));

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
        const { push } = yield* asOwner();

        const error = yield* push(
          CreateFileCommand.make({ contentType: "image/png" })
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
        const { push } = yield* asOwner();

        const authError = yield* memberClient["billing/get"](
          undefined,
          inWorkspace(workspace.id)
        ).pipe(Effect.flip);

        expect(authError).toBeInstanceOf(AuthorizationError);

        const rateError = yield* push(
          SendSupportMessageCommand.make({
            message: SupportMessage.make("Help"),
          })
        ).pipe(Effect.flatMap(rejectionOf));

        expect(rateError).toBeInstanceOf(TooManyRequestsError);

        expect(errorMessages).toStrictEqual([]);

        const rpcError = yield* push(
          CreateFileCommand.make({ contentType: "image/png" })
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
