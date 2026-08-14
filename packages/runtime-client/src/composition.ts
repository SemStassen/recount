import type { Project } from "@recount/project";
import { Layer } from "effect";

import { ProjectClient } from "./project/project-client-runtime.ts";
import { TimeTrackingClient } from "./time-tracking/time-tracking-client-runtime.ts";
import type { WorkspaceClientScope } from "./workspace/workspace-client.ts";
import { WorkspaceClient } from "./workspace/workspace-client.ts";

export {
  type CreateMutation,
  type Mutation,
  WorkspaceClient,
  type WorkspaceClientScope,
} from "./workspace/workspace-client.ts";

export const layer = (
  scope: WorkspaceClientScope,
  initial: {
    readonly projects?: ReadonlyArray<Project>;
    readonly timeRecords?: ReadonlyArray<unknown>;
  } = {}
) => {
  const ProjectClientLayer = ProjectClient.layer(
    scope.workspaceId,
    initial.projects
  );
  const TimeTrackingClientLayer = TimeTrackingClient.layer(
    scope,
    initial.timeRecords
  );
  const ClientsLayer = Layer.merge(ProjectClientLayer, TimeTrackingClientLayer);

  return WorkspaceClient.layer.pipe(Layer.provide(ClientsLayer));
};
