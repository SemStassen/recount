import { ClientId, HexColor, ProjectId } from "@recount/kernel";
import { Effect, Schema } from "effect";
import type { DateTime } from "effect";

import { HourlyRate } from "#billing";
import type { Client } from "#client";

export const ProjectName = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("ProjectName")
);

export type ProjectName = typeof ProjectName.Type;

export const Project = Schema.Struct({
  id: ProjectId,
  clientId: Schema.NullOr(ClientId),
  name: ProjectName,
  isBillable: Schema.Boolean,
  hourlyRate: Schema.NullOr(HourlyRate),
  color: HexColor,
  summary: Schema.String,
  archivedAt: Schema.NullOr(Schema.DateTimeUtc).pipe(
    Schema.withConstructorDefault(Effect.succeed(null))
  ),
});

export type Project = typeof Project.Type;

/** Shared by ordinary creation and system-derived imports. */
export const projectDefaults = {
  clientId: null,
  isBillable: true,
  hourlyRate: null,
  color: HexColor.make("#ffffff"),
  summary: "",
} satisfies Pick<
  Project,
  "clientId" | "isBillable" | "hourlyRate" | "color" | "summary"
>;

export const ProjectPatch = Schema.Struct({
  clientId: Schema.optionalKey(Project.fields.clientId),
  name: Schema.optionalKey(Project.fields.name),
  isBillable: Schema.optionalKey(Project.fields.isBillable),
  hourlyRate: Schema.optionalKey(Project.fields.hourlyRate),
  color: Schema.optionalKey(Project.fields.color),
  summary: Schema.optionalKey(Project.fields.summary),
});

export type ProjectPatch = typeof ProjectPatch.Type;

export function archiveProject(
  project: Project,
  archivedAt: DateTime.Utc
): Project {
  return Project.make({
    ...project,
    archivedAt: project.archivedAt ?? archivedAt,
  });
}

export function unarchiveProject(project: Project): Project {
  return Project.make({ ...project, archivedAt: null });
}

/** An archived Client gets no new Projects. */
export function canAssignClient(client: Client): boolean {
  return client.archivedAt === null;
}
