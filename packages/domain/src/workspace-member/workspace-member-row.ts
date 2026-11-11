import { UserId, WorkspaceRole } from "@recount/kernel";
import { Schema, Struct } from "effect";

import { ActiveWorkspaceMember, WorkspaceMember } from "./workspace-member.ts";

/** Every column an update may change: never the id or the Workspace. */
export const WorkspaceMemberValues = Schema.Struct({
  ...Struct.omit(ActiveWorkspaceMember.fields, ["id", "userId", "role"]),
  status: Schema.Literals(["active", "inactive"]),
  userId: Schema.NullOr(UserId),
  role: Schema.NullOr(WorkspaceRole),
});

export type WorkspaceMemberValues = typeof WorkspaceMemberValues.Type;

export function workspaceMemberValues(
  workspaceMember: WorkspaceMember
): WorkspaceMemberValues {
  return WorkspaceMember.match(workspaceMember, {
    active: (activeWorkspaceMember) =>
      Struct.omit(activeWorkspaceMember, ["id"]),
    inactive: (inactiveWorkspaceMember) => ({
      ...Struct.omit(inactiveWorkspaceMember, ["id"]),
      role: null,
    }),
  });
}
