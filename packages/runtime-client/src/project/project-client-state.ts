import { RepositoryError } from "@recount/core";
import type { ProjectUpdate } from "@recount/project";
import {
  Project,
  ProjectAlreadyExistsError,
  ProjectNotFoundError,
  ProjectRepository,
} from "@recount/project";
import { Effect, Option, SubscriptionRef } from "effect";

export type PendingWrite =
  | {
      readonly _tag: "Insert";
      readonly id: number;
      readonly project: Project;
    }
  | {
      readonly _tag: "Update";
      readonly id: number;
      readonly projectId: Project["id"];
      readonly patch: typeof ProjectUpdate.Type;
    };

export interface State {
  readonly authoritative: ReadonlyArray<Project>;
  readonly pending: ReadonlyArray<PendingWrite>;
}

export const findProject = (
  projects: ReadonlyArray<Project>,
  projectId: Project["id"]
) => Option.fromNullishOr(projects.find((project) => project.id === projectId));

export const removeProject = (
  projects: ReadonlyArray<Project>,
  projectId: Project["id"]
): ReadonlyArray<Project> =>
  projects.filter((project) => project.id !== projectId);

export const setProject = (
  projects: ReadonlyArray<Project>,
  accepted: Project
): ReadonlyArray<Project> =>
  projects.some((project) => project.id === accepted.id)
    ? projects.map((project) =>
        project.id === accepted.id ? accepted : project
      )
    : [...projects, accepted];

const applyPendingWrite = (
  projects: ReadonlyArray<Project>,
  write: PendingWrite
): ReadonlyArray<Project> => {
  if (write._tag === "Insert") {
    return setProject(projects, write.project);
  }

  return projects.map((project) =>
    project.id === write.projectId
      ? Project.update(project, write.patch)
      : project
  );
};

export const projectState = (state: State): ReadonlyArray<Project> => {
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
  const currentProject = (projectId: Project["id"]) =>
    projects.pipe(Effect.map((current) => findProject(current, projectId)));
  const appendPending = (write: PendingWrite) =>
    SubscriptionRef.update(state, (current) => ({
      ...current,
      pending: [...current.pending, write],
    }));

  const get: ProjectRepository["Service"]["get"] = ({ scope, projectId }) =>
    currentProject(projectId).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.fail(new ProjectNotFoundError({ projectId })),
          onSome: (project) =>
            project.workspaceId === scope.workspaceId
              ? Effect.succeed(project)
              : Effect.fail(new ProjectNotFoundError({ projectId })),
        })
      )
    );

  return ProjectRepository.of({
    get,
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
    update: ({ scope, projectId, patch }) =>
      Effect.gen(function* () {
        const current = yield* get({ scope, projectId });
        const project = Project.update(current, patch);
        yield* appendPending({
          _tag: "Update",
          id: pendingId,
          projectId,
          patch,
        });
        return project;
      }),
  });
};
