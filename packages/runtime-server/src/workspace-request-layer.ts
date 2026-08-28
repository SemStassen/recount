import type { WorkspaceActorShape } from "@recount/kernel";
import { WorkspaceActor } from "@recount/kernel";
import { ProjectCommands } from "@recount/project";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { Layer } from "effect";

import { ProjectOperations } from "./operations/project.ts";
import { TimeTrackingOperations } from "./operations/time-tracking.ts";
import { ProjectRepositoryLayer } from "./project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "./time-tracking/time-entry-repository.ts";

export const WorkspaceRequestLayer = (actor: WorkspaceActorShape) => {
  const actorLayer = Layer.succeed(WorkspaceActor, WorkspaceActor.of(actor));

  const repositoriesLayer = Layer.mergeAll(
    ProjectRepositoryLayer,
    TimeEntryRepositoryLayer
  ).pipe(Layer.provideMerge(actorLayer));

  const commandsLayer = Layer.mergeAll(
    ProjectCommands.layer,
    TimeTrackingCommands.layer
  ).pipe(Layer.provideMerge(repositoriesLayer));

  const operationsLayer = Layer.mergeAll(
    ProjectOperations.layer,
    TimeTrackingOperations.layer
  ).pipe(Layer.provideMerge(commandsLayer));

  return operationsLayer;
};

export type WorkspaceExecutionServices = Layer.Success<
  ReturnType<typeof WorkspaceRequestLayer>
>;
