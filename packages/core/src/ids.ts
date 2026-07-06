import { Schema } from "effect";

const UUIDV7 = <B extends string>(identifier: B) =>
  Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand(identifier));

export type WorkspaceId = typeof WorkspaceId.Type;
export const WorkspaceId = UUIDV7("WorkspaceId");

export type ProjectId = typeof ProjectId.Type;
export const ProjectId = UUIDV7("ProjectId");
