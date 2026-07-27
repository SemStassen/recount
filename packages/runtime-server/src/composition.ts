import { Authorization } from "@recount/authorization";
import { Database } from "@recount/db";
import { ProjectAssignments, ProjectCommands } from "@recount/project";
import { TimeTrackingCommands } from "@recount/time-tracking";
import { Layer } from "effect";

import { ProjectManagementFlows } from "./core-flows/project-management";
import { TimeTrackingFlows } from "./core-flows/time-tracking";
import { ProjectRepositoryLayer } from "./project/project-repository";
import { TimeTrackingRepositoryLayer } from "./time-tracking/time-tracking-repository";

const RepositoriesLayer = Layer.merge(
  ProjectRepositoryLayer,
  TimeTrackingRepositoryLayer
);

const ProjectCapabilitiesLayer = Layer.merge(
  ProjectCommands.layer,
  ProjectAssignments.layer
).pipe(Layer.provide(RepositoriesLayer));

const TimeTrackingCommandsLayer = TimeTrackingCommands.layer.pipe(
  Layer.provide(Layer.merge(RepositoriesLayer, ProjectCapabilitiesLayer))
);

const CommandsLayer = Layer.merge(
  ProjectCapabilitiesLayer,
  TimeTrackingCommandsLayer
);

const FlowsLayer = Layer.merge(
  ProjectManagementFlows.layer,
  TimeTrackingFlows.layer
).pipe(Layer.provide(CommandsLayer));

export const ServerRuntimeLayer = FlowsLayer.pipe(
  Layer.provide(Authorization.layer),
  Layer.provide(Database.layer)
);
