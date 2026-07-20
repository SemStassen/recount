import {
  EntitySchema,
  NonEmptyTrimmedString,
  ProjectId,
  WorkspaceId,
} from "@recount/core";
import { Schema } from "effect";

const ProjectArchivedAt = Schema.NullOr(Schema.DateTimeUtc);

export class Project extends EntitySchema.Class<Project>("Project")({
  id: EntitySchema.UuidV7Create(ProjectId),
  workspaceId: EntitySchema.Field({
    entity: WorkspaceId,
    create: WorkspaceId,
  }),
  name: EntitySchema.Field({
    entity: NonEmptyTrimmedString,
    create: Schema.String,
    patch: Schema.optionalKey(NonEmptyTrimmedString),
  }),
  isBillable: EntitySchema.Field({
    entity: Schema.Boolean,
    create: Schema.optionalKey(Schema.Boolean),
    patch: Schema.optionalKey(Schema.Boolean),
  }),
  archivedAt: EntitySchema.Field({
    entity: ProjectArchivedAt,
    patch: Schema.optionalKey(ProjectArchivedAt),
  }),
}) {
  static makeNew(input: {
    readonly id: Project["id"];
    readonly workspaceId: Project["workspaceId"];
    readonly name: Project["name"];
    readonly isBillable?: Project["isBillable"] | undefined;
  }): Project {
    return Project.make({
      ...input,
      isBillable: input.isBillable ?? false,
      archivedAt: null,
    });
  }

  static isArchived(project: Project): boolean {
    return project.archivedAt !== null;
  }

  static isAvailableForAssignment(project: Project): boolean {
    return !Project.isArchived(project);
  }

  static applyPatch(
    project: Project,
    patch: typeof Project.patch.Type
  ): Project {
    return Project.make({
      id: project.id,
      workspaceId: project.workspaceId,
      name: patch.name ?? project.name,
      isBillable: patch.isBillable ?? project.isBillable,
      archivedAt:
        patch.archivedAt === undefined ? project.archivedAt : patch.archivedAt,
    });
  }
}
