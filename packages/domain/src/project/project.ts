import { ClientId, HexColor, ProjectId } from "@recount/kernel";
import { Schema } from "effect";

export const ProjectName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ProjectName")
);

export type ProjectName = typeof ProjectName.Type;

export const Project = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
  name: ProjectName,
  isBillable: Schema.Boolean,
  color: HexColor,
  summary: Schema.String,
});

export type Project = typeof Project.Type;

/** Shared by ordinary creation and system-derived imports. */
export const projectDefaults = {
  clientId: null,
  isBillable: true,
  color: HexColor.make("#ffffff"),
  summary: "",
} satisfies Pick<Project, "clientId" | "isBillable" | "color" | "summary">;

export const ProjectPatch = Schema.Struct({
  clientId: Schema.optionalKey(Project.fields.clientId),
  name: Schema.optionalKey(Project.fields.name),
  isBillable: Schema.optionalKey(Project.fields.isBillable),
  color: Schema.optionalKey(Project.fields.color),
  summary: Schema.optionalKey(Project.fields.summary),
});

export type ProjectPatch = typeof ProjectPatch.Type;

export function updateProject(project: Project, patch: ProjectPatch): Project {
  return Project.make({ ...project, ...patch });
}
