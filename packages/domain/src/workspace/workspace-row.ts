import { Schema, Struct } from "effect";

import { Workspace } from "./workspace.ts";

/** What an update may change: never the id or the slug. */
export const WorkspaceValues = Schema.Struct(
  Struct.pick(Workspace.fields, ["name", "logoFileId"])
);
