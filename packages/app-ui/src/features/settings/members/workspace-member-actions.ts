import { SendWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import {
  assignableWorkspaceRoles,
  canSuspendWorkspaceMember,
  ChangeWorkspaceMemberRoleCommand,
  SuspendWorkspaceMemberCommand,
} from "@recount/domain/workspace-member";
import { mayRunCommand } from "@recount/kernel";
import type { EmailAddress, WorkspaceRole } from "@recount/kernel";
import type {
  ActiveWorkspaceMemberView,
  InactiveWorkspaceMemberView,
} from "@recount/protocol/rpc/workspace-member";
import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { trackEvent } from "#runtime/analytics.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

import { workspaceRoleLabels } from "./workspace-role-labels.ts";

interface WorkspaceMemberRoleChange {
  readonly workspaceMember: ActiveWorkspaceMemberView;
  readonly role: WorkspaceRole;
}

export const changeRoleWorkspaceMemberAction =
  defineAction<WorkspaceMemberRoleChange>({
    id: "workspace-member.change-role",
    label: ({ role }) => ({
      short: workspaceRoleLabels[role],
      full: `Change role to ${workspaceRoleLabels[role]}`,
    }),
    icon: Icons.UserGroup,
    runKey: ({ workspaceMember }) => workspaceMember.id,
    isAvailable: ({ workspaceMember, role }, selfWorkspaceMember) =>
      workspaceMember.role !== role &&
      assignableWorkspaceRoles(selfWorkspaceMember, workspaceMember).includes(
        role
      ),
    confirmation: ({ workspaceMember, role }) =>
      role === "owner" || workspaceMember.role === "owner"
        ? {
            title:
              role === "owner"
                ? `Make ${workspaceMember.username} an owner`
                : `Change ${workspaceMember.username}'s role to ${workspaceRoleLabels[role]}`,
            description:
              role === "owner"
                ? `${workspaceMember.username} gets full control over this workspace, including billing and other owners.`
                : `${workspaceMember.username} loses owner permissions for this workspace.`,
            confirmLabel:
              role === "owner"
                ? "Make owner"
                : `Change to ${workspaceRoleLabels[role]}`,
          }
        : null,
    run: ({ workspaceMember, role }) =>
      withExitToast(
        mutateWorkspace(
          ChangeWorkspaceMemberRoleCommand.make({
            workspaceMemberId: workspaceMember.id,
            role,
          })
        ),
        {
          success: "Role updated",
          failure: "Couldn't change role",
          errorMessages: {
            "workspace-member/LastWorkspaceOwnerError":
              "A workspace needs an owner. Make someone else an owner first.",
            "workspace-member/WorkspaceMemberNotFoundError":
              "This member no longer has access.",
          },
        }
      ),
  });

export const suspendWorkspaceMemberAction =
  defineAction<ActiveWorkspaceMemberView>({
    id: "workspace-member.suspend",
    label: { short: "Suspend", full: "Suspend member" },
    icon: Icons.Close,
    isAvailable: (workspaceMember, selfWorkspaceMember) =>
      canSuspendWorkspaceMember(selfWorkspaceMember, workspaceMember),
    confirmation: (workspaceMember) => ({
      title: `Suspend ${workspaceMember.username}`,
      description: `${workspaceMember.username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`,
      confirmLabel: "Suspend member",
    }),
    run: (workspaceMember) =>
      withExitToast(
        mutateWorkspace(
          SuspendWorkspaceMemberCommand.make({
            workspaceMemberId: workspaceMember.id,
          })
        ),
        {
          success: "Member suspended",
          failure: "Couldn't suspend member",
          errorMessages: {
            "workspace-member/WorkspaceMemberNotFoundError":
              "This member no longer exists.",
          },
        }
      ),
  });

interface InactiveWorkspaceMemberEmail {
  readonly workspaceMember: InactiveWorkspaceMemberView;
  readonly email: EmailAddress;
}

export const inviteWorkspaceMemberAction =
  defineAction<InactiveWorkspaceMemberEmail>({
    id: "workspace-member.invite",
    label: ({ email }) => `Invite ${email}`,
    icon: Icons.Plus,
    runKey: ({ workspaceMember, email }) => `${workspaceMember.id}:${email}`,
    isAvailable: (_, selfWorkspaceMember) =>
      mayRunCommand(selfWorkspaceMember.role, SendWorkspaceInvitationCommand),
    run: ({ workspaceMember, email }) =>
      withExitToast(
        mutateWorkspace(SendWorkspaceInvitationCommand.make({ email })),
        {
          success: () => ({
            type: "success",
            title: "Invitation sent",
            description: `An invitation for ${email} has been created. They'll join as ${workspaceMember.username}.`,
          }),
          failure: "Couldn't invite member",
          errorMessages: {
            "workspace-invitation/WorkspaceInvitationAlreadyMemberError": `${workspaceMember.username} has already joined the workspace.`,
          },
        }
      ).pipe(Effect.tap(() => trackEvent({ name: "member_invited" }))),
  });
