import { pgliteDatabaseLayer } from "@recount/db/tests/pglite";
import { WorkspaceActor } from "@recount/kernel";
import type { WorkspaceActorShape } from "@recount/kernel";
import { Effect, Layer } from "effect";

import type { WorkspaceFixture } from "../fixtures/workspace.ts";
import { seedWorkspace } from "../fixtures/workspace.ts";

/** Fresh migrated storage and identity on acquisition, bound to one explicit actor. */
export const workspaceTestLayer = (
  workspace: WorkspaceFixture,
  ...otherWorkspaces: ReadonlyArray<WorkspaceFixture>
) =>
  Layer.merge(
    Layer.succeed(WorkspaceActor, workspace.actor),
    Layer.effectDiscard(
      Effect.forEach([workspace, ...otherWorkspaces], seedWorkspace, {
        concurrency: 1,
        discard: true,
      })
    )
  ).pipe(Layer.provideMerge(pgliteDatabaseLayer()));

/** Rebuild actor-bound services per execution; infrastructure stays in the caller. */
export const withTestActor = <Services, Error, Requirements>(
  services: Layer.Layer<Services, Error, Requirements>,
  actor: WorkspaceActorShape
) => {
  const actorLayer = Layer.fresh(services).pipe(
    Layer.provideMerge(Layer.succeed(WorkspaceActor, actor))
  );

  return <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(Effect.provide(actorLayer));
};
