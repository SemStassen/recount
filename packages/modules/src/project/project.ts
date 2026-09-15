import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export const ProjectName = Schema.Trimmed.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ProjectName")
);

export type ProjectName = typeof ProjectName;

export type Project = typeof Project.Type;

export const Project = Schema.Struct({
  id: ProjectId,
  name: ProjectName,
  isBillable: Schema.Boolean,
});

export type ProjectPatch = typeof ProjectPatch.Type;

export const ProjectPatch = Schema.Struct({
  name: Schema.optionalKey(Project.fields.name),
  isBillable: Schema.optionalKey(Project.fields.isBillable),
});

export function updateProject(project: Project, patch: ProjectPatch): Project {
  return Project.make({
    id: project.id,
    name: patch.name ?? project.name,
    isBillable: patch.isBillable ?? project.isBillable,
  });
}
