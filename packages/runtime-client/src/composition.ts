import type { Project } from "@recount/project";
import { ProjectAssignments, ProjectRepository } from "@recount/project";
import { Effect, Layer, Option } from "effect";

import { ProjectClient } from "./project/project-client-runtime";
import { TimeTrackingClient } from "./time-tracking/time-tracking-client-runtime";
import type { WorkspaceClientScope } from "./workspace/workspace-client";
import { WorkspaceClient } from "./workspace/workspace-client";

export {
  type CreateMutation,
  type Mutation,
  WorkspaceClient,
  type WorkspaceClientScope,
} from "./workspace/workspace-client";

export const layer = (
  scope: WorkspaceClientScope,
  initial: {
    readonly projects?: ReadonlyArray<Project.Type>;
    readonly timeRecords?: ReadonlyArray<unknown>;
  } = {}
) => {
  const ProjectClientLayer = ProjectClient.layer(
    scope.workspaceId,
    initial.projects
  );
  const ProjectAssignmentRepositoryLayer = Layer.effect(
    ProjectRepository,
    Effect.gen(function* () {
      const projectClient = yield* ProjectClient;

      return ProjectRepository.of({
        findById: ({ scope: requestedScope, projectId }) =>
          projectClient.projects.pipe(
            Effect.map((projects) =>
              Option.fromNullishOr(
                projects.find(
                  (project) =>
                    project.id === projectId &&
                    project.workspaceId === requestedScope.workspaceId
                )
              )
            )
          ),
        insert: () => Effect.die("Client assignment repository is read-only"),
        update: () => Effect.die("Client assignment repository is read-only"),
      });
    })
  ).pipe(Layer.provide(ProjectClientLayer));
  const ProjectAssignmentsLayer = ProjectAssignments.layer.pipe(
    Layer.provide(ProjectAssignmentRepositoryLayer)
  );
  const TimeTrackingClientLayer = TimeTrackingClient.layer(
    scope,
    initial.timeRecords
  ).pipe(Layer.provide(ProjectAssignmentsLayer));
  const ClientsLayer = Layer.merge(ProjectClientLayer, TimeTrackingClientLayer);

  return WorkspaceClient.layer.pipe(Layer.provide(ClientsLayer));
};
