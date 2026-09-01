import { ProjectCommands } from "@recount/modules/project";
import { TimeTrackingCommands } from "@recount/modules/time-tracking";
import { Layer } from "effect";

import { ProjectQueries, ProjectRepositoryLayer } from "#modules/project";
import {
  TimeTrackingQueries,
  TimeEntryRepositoryLayer,
} from "#modules/time-tracking";

import { ProjectOperations } from "./operations/project.ts";
import { TimeTrackingOperations } from "./operations/time-tracking.ts";

const repositoriesLayer = Layer.mergeAll(
  ProjectRepositoryLayer,
  TimeEntryRepositoryLayer
);

const commandsLayer = Layer.mergeAll(
  ProjectCommands.layer,
  TimeTrackingCommands.layer
).pipe(Layer.provideMerge(repositoriesLayer));

/**
 * Request-scoped capability graph. Repositories capture the trusted
 * WorkspaceActor from the environment; global infrastructure stays outside it.
 */
export const WorkspaceExecutionLayer = Layer.mergeAll(
  ProjectOperations.layer,
  TimeTrackingOperations.layer,
  ProjectQueries.layer,
  TimeTrackingQueries.layer
).pipe(Layer.provideMerge(commandsLayer));

export type WorkspaceExecutionServices = Layer.Success<
  typeof WorkspaceExecutionLayer
>;
