import {
  generateUUID,
  NonEmptyTrimmedString,
  ProjectId,
  WorkspaceId,
  WorkspaceScope,
} from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

const GeneratedProjectId = ProjectId.pipe(
  S.withConstructorDefault(Effect.sync(() => ProjectId.make(generateUUID())))
);

export type ProjectScope = typeof ProjectScope.Type;
export const ProjectScope = S.Struct({
  ...WorkspaceScope.fields,
});

export type ProjectCreate = typeof ProjectCreate.Type;
export const ProjectCreate = S.Struct({
  id: GeneratedProjectId,
  name: NonEmptyTrimmedString,
  isBillable: S.optionalKey(S.Boolean),
});

export type ProjectUpdate = typeof ProjectUpdate.Type;
export const ProjectUpdate = S.Struct({
  name: S.optionalKey(NonEmptyTrimmedString),
  isBillable: S.optionalKey(S.Boolean),
});

export type Project = typeof Project.Type;
export const Project = S.Struct({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: S.Boolean,
});

export function createProject(
  scope: ProjectScope,
  data: ProjectCreate
): Project {
  return Project.make({
    id: data.id,
    workspaceId: scope.workspaceId,
    name: data.name,
    isBillable: data.isBillable ?? false,
  });
}

export function updateProject(project: Project, patch: ProjectUpdate): Project {
  return Project.make({
    id: project.id,
    workspaceId: project.workspaceId,
    name: patch.name ?? project.name,
    isBillable: patch.isBillable ?? project.isBillable,
  });
}
