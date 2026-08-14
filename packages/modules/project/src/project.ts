import {
  generateUUID,
  NonEmptyTrimmedString,
  ProjectId,
  WorkspaceId,
  WorkspaceScope,
} from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

export type ProjectScope = typeof ProjectScope.Type;
export const ProjectScope = WorkspaceScope;

export type Project = typeof Project.Type;
export const Project = S.Struct({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: S.Boolean,
});

const GeneratedProjectId = ProjectId.pipe(
  S.withConstructorDefault(Effect.sync(() => ProjectId.make(generateUUID())))
);

export type ProjectCreate = typeof ProjectCreate.Type;
export const ProjectCreate = S.Struct({
  id: GeneratedProjectId,
  name: Project.fields.name,
  isBillable: S.optionalKey(Project.fields.isBillable),
});

export type ProjectUpdate = typeof ProjectUpdate.Type;
export const ProjectUpdate = S.Struct({
  name: S.optionalKey(Project.fields.name),
  isBillable: S.optionalKey(Project.fields.isBillable),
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
