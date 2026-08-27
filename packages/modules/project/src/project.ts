import { ProjectId } from "@recount/kernel";
import * as S from "effect/Schema";

export type Project = typeof Project.Type;
export const Project = S.Struct({
  id: ProjectId,
  name: S.Trimmed.check(S.isMinLength(1)),
  isBillable: S.Boolean,
});

export type ProjectPatch = typeof ProjectPatch.Type;
export const ProjectPatch = S.Struct({
  name: S.optionalKey(Project.fields.name),
  isBillable: S.optionalKey(Project.fields.isBillable),
});

export function updateProject(project: Project, patch: ProjectPatch): Project {
  return Project.make({
    id: project.id,
    name: patch.name ?? project.name,
    isBillable: patch.isBillable ?? project.isBillable,
  });
}
