import {
  generateUUID,
  NonEmptyTrimmedString,
  ProjectId,
  WorkspaceId,
} from "@recount/core";
import { Effect, Schema } from "effect";

export interface ProjectScope {
  readonly workspaceId: WorkspaceId;
}

export const ProjectCreate = Schema.Struct({
  id: ProjectId.pipe(
    Schema.withConstructorDefault(
      Effect.sync(() => ProjectId.make(generateUUID()))
    )
  ),
  name: NonEmptyTrimmedString,
  isBillable: Schema.optionalKey(Schema.Boolean),
});

export const ProjectUpdate = Schema.Struct({
  name: Schema.optionalKey(NonEmptyTrimmedString),
  isBillable: Schema.optionalKey(Schema.Boolean),
});

export class Project extends Schema.Class<Project>("Project")({
  id: ProjectId,
  workspaceId: WorkspaceId,
  name: NonEmptyTrimmedString,
  isBillable: Schema.Boolean,
}) {
  static create(
    scope: ProjectScope,
    create: typeof ProjectCreate.Type
  ): Project {
    return Project.make({
      id: create.id,
      workspaceId: scope.workspaceId,
      name: create.name,
      isBillable: create.isBillable ?? false,
    });
  }

  static update(project: Project, update: typeof ProjectUpdate.Type): Project {
    return Project.make({
      id: project.id,
      workspaceId: project.workspaceId,
      name: update.name ?? project.name,
      isBillable: update.isBillable ?? project.isBillable,
    });
  }
}
