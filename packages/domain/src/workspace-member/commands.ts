import {
  anyMember,
  AuthorizationError,
  TaggedCommand,
  WorkspaceMemberId,
} from "@recount/kernel";
import { DateTime, Schema } from "effect";

import {
  LastWorkspaceOwnerError,
  WorkspaceMemberNotFoundError,
} from "./workspace-member-errors.ts";
import { WorkspaceMemberPatch } from "./workspace-member.ts";

export const UpdateSelfWorkspaceMemberCommand = TaggedCommand(
  "workspace-member/UpdateSelfWorkspaceMember",
  {
    patch: WorkspaceMemberPatch,
  },
  { access: anyMember, rejects: [] }
);

export type UpdateSelfWorkspaceMemberCommand =
  typeof UpdateSelfWorkspaceMemberCommand.Type;

/** Removing one's own id leaves the Workspace, so every Member may run it. */
export const RemoveWorkspaceMemberCommand = TaggedCommand(
  "workspace-member/RemoveWorkspaceMember",
  {
    workspaceMemberId: WorkspaceMemberId,
    removedAt: Schema.DateTimeUtc.pipe(
      Schema.withConstructorDefault(DateTime.now)
    ),
  },
  {
    access: anyMember,
    rejects: [
      AuthorizationError,
      WorkspaceMemberNotFoundError,
      LastWorkspaceOwnerError,
    ],
  }
);

export type RemoveWorkspaceMemberCommand =
  typeof RemoveWorkspaceMemberCommand.Type;
