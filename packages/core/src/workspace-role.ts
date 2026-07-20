import { Schema } from "effect";

export type WorkspaceRole = typeof WorkspaceRole.Type;
export const WorkspaceRole = Schema.Literals(["Owner", "Admin", "Member"]);
