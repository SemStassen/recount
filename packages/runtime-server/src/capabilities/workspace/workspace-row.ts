import { Workspace } from "@recount/domain/workspace";
import { Schema } from "effect";

export const WorkspaceRow = Schema.Struct({
  ...Workspace.fields,
  timeZone: Schema.TimeZoneNamedFromString,
});
