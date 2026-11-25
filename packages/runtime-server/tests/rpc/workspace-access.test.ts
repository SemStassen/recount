import { describe, expect, it } from "@effect/vitest";
import { WorkspaceAccessDeniedError } from "@recount/kernel";
import { Effect } from "effect";
import { HttpApiError } from "effect/http-api";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { appRpcClientAs, inWorkspace } from "../harness/rpc.ts";
import { pgliteRuntimeTestLayer } from "../harness/runtime.ts";

describe("Workspace access", () => {
  it.effect("refuses a Workspace the user is not a member of", () =>
    Effect.gen(function* () {
      const { user } = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const otherWorkspace = yield* seedWorkspace();

      const client = yield* appRpcClientAs(user);

      const error = yield* client["project/list"](
        undefined,
        inWorkspace(otherWorkspace.id)
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new WorkspaceAccessDeniedError({ workspaceId: otherWorkspace.id })
      );
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("refuses a Workspace request without a Workspace header", () =>
    Effect.gen(function* () {
      const { user } = yield* seedUserWithWorkspaceMembership({
        workspace: yield* seedWorkspace(),
        role: "owner",
      });

      const client = yield* appRpcClientAs(user);

      const error = yield* client["project/list"]().pipe(Effect.flip);

      expect(error).toBeInstanceOf(HttpApiError.BadRequest);
    }).pipe(Effect.scoped, Effect.provide(pgliteRuntimeTestLayer))
  );
});
