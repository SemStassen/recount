import { ProjectId } from "@recount/core";
import { Schema } from "effect";

export const ProjectCommand = Schema.TaggedUnion({
  "project/Create": {
    projectId: ProjectId,
    name: Schema.String,
    isBillable: Schema.optionalKey(Schema.Boolean),
  },
  "project/Update": {
    projectId: ProjectId,
    patch: Schema.Struct({
      name: Schema.optionalKey(Schema.String),
      isBillable: Schema.optionalKey(Schema.Boolean),
    }),
  },
  "project/Delete": {
    projectId: ProjectId,
  },
});
export type ProjectCommand = typeof ProjectCommand.Type;

export const CreateProjectCommand = ProjectCommand.cases["project/Create"];
export type CreateProjectCommand = typeof CreateProjectCommand.Type;

export const UpdateProjectCommand = ProjectCommand.cases["project/Update"];
export type UpdateProjectCommand = typeof UpdateProjectCommand.Type;

export const DeleteProjectCommand = ProjectCommand.cases["project/Delete"];
export type DeleteProjectCommand = typeof DeleteProjectCommand.Type;
