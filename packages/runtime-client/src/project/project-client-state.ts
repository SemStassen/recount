import { RepositoryError } from "@recount/core";
import type { Project } from "@recount/project";
import {
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { Effect, Option, SubscriptionRef } from "effect";

export type PendingWrite =
  | {
      readonly _tag: "Insert";
      readonly id: number;
      readonly project: Project.Type;
    }
  | {
      readonly _tag: "Update";
      readonly id: number;
      readonly project: Project.Type;
    };

export interface State {
  readonly authoritative: ReadonlyArray<Project.Type>;
  readonly pending: ReadonlyArray<PendingWrite>;
}

export const findProject = (
  projects: ReadonlyArray<Project.Type>,
  projectId: Project.Type["id"]
) => Option.fromNullishOr(projects.find((project) => project.id === projectId));

export const removeProject = (
  projects: ReadonlyArray<Project.Type>,
  projectId: Project.Type["id"]
): ReadonlyArray<Project.Type> =>
  projects.filter((project) => project.id !== projectId);

export const setProject = (
  projects: ReadonlyArray<Project.Type>,
  accepted: Project.Type
): ReadonlyArray<Project.Type> =>
  projects.some((project) => project.id === accepted.id)
    ? projects.map((project) =>
        project.id === accepted.id ? accepted : project
      )
    : [...projects, accepted];

const applyPendingWrite = (
  projects: ReadonlyArray<Project.Type>,
  write: PendingWrite
): ReadonlyArray<Project.Type> => {
  if (write._tag === "Insert") {
    return setProject(projects, write.project);
  }

  return setProject(projects, write.project);
};

export const projectState = (state: State): ReadonlyArray<Project.Type> => {
  let projects = state.authoritative;
  for (const write of state.pending) {
    projects = applyPendingWrite(projects, write);
  }
  return projects;
};

export const makeProjectRepository = (
  state: SubscriptionRef.SubscriptionRef<State>,
  pendingId: number
): ProjectRepository["Service"] => {
  const projects = SubscriptionRef.get(state).pipe(Effect.map(projectState));
  const currentProject = (projectId: Project.Type["id"]) =>
    projects.pipe(Effect.map((current) => findProject(current, projectId)));
  const appendPending = (write: PendingWrite) =>
    SubscriptionRef.update(state, (current) => ({
      ...current,
      pending: [...current.pending, write],
    }));

  const findById: ProjectRepository["Service"]["findById"] = ({
    scope,
    projectId,
  }) =>
    currentProject(projectId).pipe(
      Effect.map(
        Option.filter((project) => project.workspaceId === scope.workspaceId)
      )
    );

  return ProjectRepository.of({
    findById,
    insert: ({ scope, project }) =>
      Effect.gen(function* () {
        if (project.workspaceId !== scope.workspaceId) {
          return yield* Effect.fail(
            new RepositoryError({
              cause: "Project does not belong to the current Workspace",
            })
          );
        }
        if (Option.isSome(yield* currentProject(project.id))) {
          return yield* Effect.fail(
            new ProjectAlreadyExistsError({
              projectId: project.id,
            })
          );
        }
        yield* appendPending({ _tag: "Insert", id: pendingId, project });
        return project;
      }),
    update: ({ scope, project }) =>
      Effect.gen(function* () {
        const maybeProject = yield* findById({
          scope,
          projectId: project.id,
        });
        if (Option.isNone(maybeProject)) {
          return yield* Effect.fail(
            new ProjectNotFoundError({ projectId: project.id })
          );
        }
        yield* appendPending({
          _tag: "Update",
          id: pendingId,
          project,
        });
        return project;
      }),
  });
};
