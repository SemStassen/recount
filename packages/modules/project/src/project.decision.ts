import { ProjectId } from "@recount/core";
import type { WorkspaceId } from "@recount/core";
import { Effect, Option, Schema } from "effect";

import { ProjectCommand } from "./project.command";
import { Project } from "./project.entity";

export type ProjectEntity = typeof Project.entity.Type;

export class ProjectAlreadyExists extends Schema.TaggedErrorClass<ProjectAlreadyExists>()(
  "project/AlreadyExists",
  { projectId: ProjectId }
) {}

export class ProjectNotFound extends Schema.TaggedErrorClass<ProjectNotFound>()(
  "project/NotFound",
  { projectId: ProjectId }
) {}

export class ProjectEmptyPatch extends Schema.TaggedErrorClass<ProjectEmptyPatch>()(
  "project/EmptyPatch",
  {}
) {}

export class ProjectInvalid extends Schema.TaggedErrorClass<ProjectInvalid>()(
  "project/Invalid",
  {}
) {}

export type ProjectCommandError =
  | ProjectAlreadyExists
  | ProjectNotFound
  | ProjectEmptyPatch
  | ProjectInvalid;

type ProjectCommandEffect = Effect.Effect<
  Option.Option<ProjectEntity>,
  ProjectCommandError
>;

export const decideProjectCommand = Effect.fnUntraced(function* (
  command: ProjectCommand,
  workspaceId: WorkspaceId,
  current: Option.Option<ProjectEntity>
) {
  return yield* ProjectCommand.match(command, {
    "project/Create": (create): ProjectCommandEffect => {
      if (Option.isSome(current)) {
        return Effect.fail(
          new ProjectAlreadyExists({ projectId: create.projectId })
        );
      }

      return Option.match(
        Project.entity.makeOption({
          id: create.projectId,
          workspaceId,
          name: create.name,
          isBillable: create.isBillable ?? false,
        }),
        {
          onNone: () => Effect.fail(new ProjectInvalid()),
          onSome: (project) => Effect.succeed(Option.some(project)),
        }
      );
    },
    "project/Update": (update): ProjectCommandEffect =>
      Option.match(current, {
        onNone: () =>
          Effect.fail(new ProjectNotFound({ projectId: update.projectId })),
        onSome: (project) => {
          if (project.id !== update.projectId) {
            return Effect.fail(
              new ProjectNotFound({ projectId: update.projectId })
            );
          }

          if (
            update.patch.name === undefined &&
            update.patch.isBillable === undefined
          ) {
            return Effect.fail(new ProjectEmptyPatch());
          }

          return Option.match(
            Project.entity.makeOption({ ...project, ...update.patch }),
            {
              onNone: () => Effect.fail(new ProjectInvalid()),
              onSome: (next) => Effect.succeed(Option.some(next)),
            }
          );
        },
      }),
    "project/Delete": (remove): ProjectCommandEffect =>
      Option.match(current, {
        onNone: () =>
          Effect.fail(new ProjectNotFound({ projectId: remove.projectId })),
        onSome: (project) =>
          project.id === remove.projectId
            ? Effect.succeed(Option.none<ProjectEntity>())
            : Effect.fail(new ProjectNotFound({ projectId: remove.projectId })),
      }),
  });
});

export const applyProjectResult = (
  projects: ReadonlyArray<ProjectEntity>,
  workspaceId: WorkspaceId,
  command: ProjectCommand,
  next: Option.Option<ProjectEntity>
): ReadonlyArray<ProjectEntity> =>
  Option.match(next, {
    onNone: () =>
      projects.filter(
        (project) =>
          project.workspaceId !== workspaceId ||
          project.id !== command.projectId
      ),
    onSome: (project) => {
      const existing = projects.findIndex(
        (candidate) =>
          candidate.workspaceId === workspaceId && candidate.id === project.id
      );
      if (existing === -1) {
        return [...projects, project];
      }

      return projects.map((candidate) =>
        candidate.workspaceId === workspaceId && candidate.id === project.id
          ? project
          : candidate
      );
    },
  });
