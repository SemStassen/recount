import { describe, expect, it } from "@effect/vitest";
import { TooManyRequestsError } from "@recount/protocol/rpc/errors";
import { Effect, Logger } from "effect";
import { HttpApiError } from "effect/http-api";

import { FileStorage } from "#file-storage";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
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
        { message: "Help" },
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
    "logs a defect and answers only InternalServerError, without its detail",
    () => {
      const defect = new Error("private storage failure");
      const messages: Array<unknown> = [];

      return Effect.gen(function* () {
        const { client, options } = yield* ownerClient();

        const error = yield* client["file/create"](
          { contentType: "image/png" },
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
});
