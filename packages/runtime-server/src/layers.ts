import { ProjectCommands } from "@recount/project";
import { Layer } from "effect";

import { ProjectManagementFlows } from "./core-flows/project-management";
import { layer as projectQueriesLayer } from "./project/project-queries";
import { layer as projectRepositoryLayer } from "./project/project-repository.layer";

const projectCommandsLayer = ProjectCommands.layer.pipe(
  Layer.provide(projectRepositoryLayer)
);

export const projectManagementFlowsLayerPostgres =
  ProjectManagementFlows.layer.pipe(
    Layer.provide(Layer.mergeAll(projectQueriesLayer, projectCommandsLayer))
  );
