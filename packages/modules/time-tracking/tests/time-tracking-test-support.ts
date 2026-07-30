import {
  generateUUID,
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { ProjectAssignments } from "@recount/project";
import {
  TimeTrackingCommands,
  TimeTrackingRepository,
} from "@recount/time-tracking";
import { Effect, Layer } from "effect";

export const makeTimeRecordIdFixture = () => TimeRecordId.make(generateUUID());

export const makeTimeTrackingFixtures = () => {
  const workspaceId = WorkspaceId.make(generateUUID());
  const workspaceMemberId = WorkspaceMemberId.make(generateUUID());

  return {
    workspaceId,
    otherWorkspaceId: WorkspaceId.make(generateUUID()),
    workspaceMemberId,
    otherWorkspaceMemberId: WorkspaceMemberId.make(generateUUID()),
    timeRecordId: makeTimeRecordIdFixture(),
    secondTimeRecordId: makeTimeRecordIdFixture(),
    projectId: ProjectId.make(generateUUID()),
    scope: { workspaceId, workspaceMemberId },
  } as const;
};

export const makeTimeTrackingTestLayer = (
  repository: TimeTrackingRepository["Service"]
) => {
  const repositoryLayer = Layer.succeed(TimeTrackingRepository, repository);
  const projectAssignmentsLayer = Layer.succeed(
    ProjectAssignments,
    ProjectAssignments.of({ require: () => Effect.void })
  );
  const commandsLayer = TimeTrackingCommands.layer.pipe(
    Layer.provide(Layer.merge(repositoryLayer, projectAssignmentsLayer))
  );

  return Layer.mergeAll(
    repositoryLayer,
    projectAssignmentsLayer,
    commandsLayer
  );
};
