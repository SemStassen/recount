import { projectsTable } from "@recount/db";
import { Project } from "@recount/project";
import {
  createSelectSchema,
  createUpdateSchema,
} from "drizzle-orm/effect-schema";

const ProjectTableRow = createSelectSchema(projectsTable, {
  id: () => Project.fields.id,
  workspaceId: () => Project.fields.workspaceId,
  name: () => Project.fields.name,
  isBillable: () => Project.fields.isBillable,
});

export const ProjectRow = ProjectTableRow.mapFields((fields) => ({
  id: fields.id,
  workspaceId: fields.workspaceId,
  name: fields.name,
  isBillable: fields.isBillable,
}));

const ProjectTableUpdate = createUpdateSchema(projectsTable, {
  name: () => Project.fields.name,
  isBillable: () => Project.fields.isBillable,
});

export const ProjectRowPatch = ProjectTableUpdate.mapFields((fields) => ({
  name: fields.name,
  isBillable: fields.isBillable,
}));
