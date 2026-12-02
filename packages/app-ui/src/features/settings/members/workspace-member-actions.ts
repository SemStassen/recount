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
import { Effect, Exit } from "effect";

import { defineAction } from "#action/action.ts";
import type { Action, ActionViewer } from "#action/action.ts";
import { mutateWorkspace } from "#command/command-client.ts";
import { track } from "#runtime/runtime.ts";
import { askConfirmation, showExitToast } from "#runtime/ui-services.ts";

const changeWorkspaceMemberRoleTo = (role: WorkspaceRole) => ({
  isAvailable: (
    workspaceMember: ActiveWorkspaceMemberView,
    { self }: ActionViewer
  ) =>
    workspaceMember.role !== role &&
    assignableWorkspaceRoles(self, workspaceMember).includes(role),
  run: Effect.fnUntraced(function* (
    workspaceMember: ActiveWorkspaceMemberView
  ) {
    const exit = yield* Effect.exit(
      mutateWorkspace(
        ChangeWorkspaceMemberRoleCommand.make({
          workspaceMemberId: workspaceMember.id,
          role,
        })
      )
    );

    yield* showExitToast(exit, {
      failure: "Couldn't change role",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "A workspace needs an owner. Make someone else an owner first.",
        "workspace-member/WorkspaceMemberNotFoundError":
          "This member no longer has access.",
      },
    });
  }),
});

const assignOwnerRoleWorkspaceMemberAction =
  defineAction<ActiveWorkspaceMemberView>({
    id: "workspace-member.assign-owner-role",
    label: { short: "Make owner", full: "Change role to owner" },
    icon: Icons.UserGroup,
    ...changeWorkspaceMemberRoleTo("owner"),
  });

const assignAdminRoleWorkspaceMemberAction =
  defineAction<ActiveWorkspaceMemberView>({
    id: "workspace-member.assign-admin-role",
    label: { short: "Make admin", full: "Change role to admin" },
    icon: Icons.UserGroup,
    ...changeWorkspaceMemberRoleTo("admin"),
  });

const assignMemberRoleWorkspaceMemberAction =
  defineAction<ActiveWorkspaceMemberView>({
    id: "workspace-member.assign-member-role",
    label: { short: "Make member", full: "Change role to member" },
    icon: Icons.UserGroup,
    ...changeWorkspaceMemberRoleTo("member"),
  });

export const suspendWorkspaceMemberAction =
  defineAction<ActiveWorkspaceMemberView>({
    id: "workspace-member.suspend",
    label: { short: "Suspend", full: "Suspend member" },
    icon: Icons.Close,
    isAvailable: (workspaceMember, { self }) =>
      canSuspendWorkspaceMember(self, workspaceMember),
    run: Effect.fnUntraced(function* (workspaceMember) {
      const isConfirmed = yield* askConfirmation({
        title: `Suspend ${workspaceMember.username}`,
        description: `${workspaceMember.username} loses access to this workspace. Their time entries stay. Inviting them again gives back their access and history.`,
        confirmLabel: "Suspend member",
      });

      if (!isConfirmed) {
        return;
      }

      const exit = yield* Effect.exit(
        mutateWorkspace(
          SuspendWorkspaceMemberCommand.make({
            workspaceMemberId: workspaceMember.id,
          })
        )
      );

      yield* showExitToast(exit, {
        failure: "Couldn't suspend member",
        errorMessages: {
          "workspace-member/WorkspaceMemberNotFoundError":
            "This member no longer exists.",
        },
      });
    }),
  });

export const workspaceMemberRoleActions: Readonly<
  Record<WorkspaceRole, Action<ActiveWorkspaceMemberView>>
> = {
  owner: assignOwnerRoleWorkspaceMemberAction,
  admin: assignAdminRoleWorkspaceMemberAction,
  member: assignMemberRoleWorkspaceMemberAction,
};

export const activeWorkspaceMemberActions: ReadonlyArray<
  Action<ActiveWorkspaceMemberView>
> = [
  assignOwnerRoleWorkspaceMemberAction,
  assignAdminRoleWorkspaceMemberAction,
  assignMemberRoleWorkspaceMemberAction,
  suspendWorkspaceMemberAction,
];

interface InactiveWorkspaceMemberEmail {
  readonly workspaceMember: InactiveWorkspaceMemberView;
  readonly email: EmailAddress;
}

export const inviteWorkspaceMemberAction =
  defineAction<InactiveWorkspaceMemberEmail>({
    id: "workspace-member.invite",
    label: ({ email }) => ({
      short: `Invite ${email}`,
      full: `Invite ${email}`,
    }),
    icon: Icons.Plus,
    runKey: ({ email }) => email,
    isAvailable: (_, { self }) =>
      mayRunCommand(self.role, SendWorkspaceInvitationCommand),
    run: Effect.fnUntraced(function* ({ workspaceMember, email }) {
      const exit = yield* Effect.exit(
        mutateWorkspace(SendWorkspaceInvitationCommand.make({ email }))
      );

      yield* showExitToast(exit, {
        success: () => ({
          type: "success",
          title: "Invitation sent",
          description: `An invitation for ${email} has been created. They'll join as ${workspaceMember.username}.`,
        }),
        failure: "Couldn't invite member",
        errorMessages: {
          "workspace-invitation/WorkspaceInvitationAlreadyMemberError": `${workspaceMember.username} has already joined the workspace.`,
        },
      });

      if (Exit.isSuccess(exit)) {
        track({ name: "member_invited" });
      }
    }),
  });
