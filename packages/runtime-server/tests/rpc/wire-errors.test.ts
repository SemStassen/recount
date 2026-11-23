import { describe, expect, it } from "@effect/vitest";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  ExternalScopeId,
  generateUuid,
  ProjectId,
  Slug,
} from "@recount/kernel";
import {
  ProjectNotFoundError,
  TooManyRequestsError,
  WorkspaceSlugTakenError,
} from "@recount/protocol/rpc/errors";
import { DateTime, Effect, Redacted } from "effect";
import { HttpApiError } from "effect/http-api";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { RateLimits } from "../../src/rate-limits/rate-limits.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

/** A signed-in client in a fresh Workspace, for errors that do not depend on who asks. */
const memberClient = Effect.fnUntraced(function* (
  role: "owner" | "member" = "owner"
) {
  const workspace = yield* seedWorkspace();
  const { user } = yield* seedUserWithWorkspaceMembership({ workspace, role });

  return {
    client: yield* appRpcClientAs(user),
    options: inWorkspace(workspace.id),
  };
});

describe("errors on the wire", () => {
  it.effect("turns a missing Project into the RPC's not-found error", () =>
    Effect.gen(function* () {
      const { client, options } = yield* memberClient();

      const error = yield* client["project/get"](
        { id: ProjectId.make(generateUuid()) },
        options
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(ProjectNotFoundError);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("turns a taken slug into WorkspaceSlugTakenError", () =>
    Effect.gen(function* () {
      const taken = yield* seedWorkspace({ slug: "taken" });
      const { client } = yield* memberClient();

      const error = yield* client["workspace/create"]({
        name: WorkspaceName.make("Second"),
        slug: Slug.make(taken.slug),
        timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
      }).pipe(Effect.flip);

      expect(error).toBeInstanceOf(WorkspaceSlugTakenError);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("turns an authorization refusal into Forbidden", () =>
    Effect.gen(function* () {
      const { client, options } = yield* memberClient("member");

      const error = yield* client["import/preview"](
        {
          credentials: {
            provider: "toggl",
            secrets: { apiKey: Redacted.make("toggl-token") },
            externalScopeId: ExternalScopeId.make("42"),
          },
        },
        options
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(HttpApiError.Forbidden);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("turns a refused rate limit into TooManyRequestsError", () =>
    Effect.gen(function* () {
      const { client, options } = yield* memberClient();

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

  it.effect("answers a defect with InternalServerError and no detail", () =>
    Effect.gen(function* () {
      const { client, options } = yield* memberClient();

      // The test FileStorage dies when called.
      const error = yield* client["file/create"](
        { contentType: "image/png" },
        options
      ).pipe(Effect.flip);

      expect(error).toBeInstanceOf(HttpApiError.InternalServerError);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});
