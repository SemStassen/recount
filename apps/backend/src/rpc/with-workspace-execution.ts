import { WorkspaceActor } from "@recount/kernel";
import { WorkspaceContext } from "@recount/protocol";
import { WorkspaceRequestLayer } from "@recount/runtime-server";
import type { WorkspaceExecutionServices } from "@recount/runtime-server";
import { Effect } from "effect";

/** Runs a workspace mutation handler with its trusted, actor-scoped graph. */
export const withWorkspaceExecution =
  <Payload, A, E>(
    handler: (
      payload: Payload
    ) => Effect.Effect<A, E, WorkspaceExecutionServices>
  ) =>
  (payload: Payload) =>
    Effect.gen(function* () {
      const workspace = yield* WorkspaceContext;

      const actor = WorkspaceActor.of({
        workspaceId: workspace.workspace.id,
        workspaceMemberId: workspace.workspaceMember.id,
        role: workspace.workspaceMember.role,
      });

      return yield* handler(payload).pipe(
        Effect.provide(WorkspaceRequestLayer(actor), { local: true })
      );
    });
