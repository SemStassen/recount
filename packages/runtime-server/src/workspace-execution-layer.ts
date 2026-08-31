import { ProjectCommands } from "@recount/project";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { Layer } from "effect";

import { ProjectOperations } from "./operations/project.ts";
import { TimeTrackingOperations } from "./operations/time-tracking.ts";
import { ProjectQueries } from "./project/project-queries.ts";
import { ProjectRepositoryLayer } from "./project/project-repository.ts";
import { TimeEntryRepositoryLayer } from "./time-tracking/time-entry-repository.ts";
import { TimeTrackingQueries } from "./time-tracking/time-tracking-queries.ts";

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
