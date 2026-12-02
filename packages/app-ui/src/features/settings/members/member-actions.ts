import { SendWorkspaceInvitationCommand } from "@recount/domain/workspace-invitation";
import {
  assignableWorkspaceRoles,
  canSuspendWorkspaceMember,
  ChangeWorkspaceMemberRoleCommand,
  LeaveWorkspaceCommand,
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
import {
  askConfirmation,
  navigateTo,
  showExitToast,
} from "#runtime/ui-services.ts";

const changeMemberRoleTo = (role: WorkspaceRole) => ({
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

const assignOwnerRoleMemberAction = defineAction<ActiveWorkspaceMemberView>({
  id: "member.assign-owner-role",
  label: { short: "Make owner", full: "Change role to owner" },
  icon: Icons.UserGroup,
  ...changeMemberRoleTo("owner"),
});

const assignAdminRoleMemberAction = defineAction<ActiveWorkspaceMemberView>({
  id: "member.assign-admin-role",
  label: { short: "Make admin", full: "Change role to admin" },
  icon: Icons.UserGroup,
  ...changeMemberRoleTo("admin"),
});

const assignMemberRoleMemberAction = defineAction<ActiveWorkspaceMemberView>({
  id: "member.assign-member-role",
  label: { short: "Make member", full: "Change role to member" },
  icon: Icons.UserGroup,
  ...changeMemberRoleTo("member"),
});

export const leaveWorkspaceAction = defineAction<ActiveWorkspaceMemberView>({
  id: "workspace.leave",
  label: { short: "Leave workspace", full: "Leave workspace" },
  icon: Icons.ArrowLeft,
  isAvailable: (workspaceMember, { self }) => workspaceMember.id === self.id,
  run: Effect.fnUntraced(function* (_, { workspace }) {
    const isConfirmed = yield* askConfirmation({
      title: `Leave ${workspace.name}`,
      description:
        "You lose access to this workspace. Your time entries stay. If you are invited again, you get your access and history back.",
      confirmLabel: "Leave workspace",
    });

    if (!isConfirmed) {
      return;
    }

    const exit = yield* Effect.exit(
      mutateWorkspace(LeaveWorkspaceCommand.make({}))
    );

    yield* showExitToast(exit, {
      failure: "Couldn't leave workspace",
      errorMessages: {
        "workspace-member/LastWorkspaceOwnerError":
          "You are the only owner of this workspace. Make someone else an owner first.",
      },
    });

    if (Exit.isSuccess(exit)) {
      yield* navigateTo({ to: "/", reloadDocument: true });
    }
  }),
});

export const suspendMemberAction = defineAction<ActiveWorkspaceMemberView>({
  id: "member.suspend",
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

export const memberRoleActions: Readonly<
  Record<WorkspaceRole, Action<ActiveWorkspaceMemberView>>
> = {
  owner: assignOwnerRoleMemberAction,
  admin: assignAdminRoleMemberAction,
  member: assignMemberRoleMemberAction,
};

export const activeMemberActions: ReadonlyArray<
  Action<ActiveWorkspaceMemberView>
> = [
  assignOwnerRoleMemberAction,
  assignAdminRoleMemberAction,
  assignMemberRoleMemberAction,
  leaveWorkspaceAction,
  suspendMemberAction,
];

interface InactiveMemberEmail {
  readonly workspaceMember: InactiveWorkspaceMemberView;
  readonly email: EmailAddress;
}

export const inviteMemberAction = defineAction<InactiveMemberEmail>({
  id: "member.invite",
  label: ({ email }) => ({ short: `Invite ${email}`, full: `Invite ${email}` }),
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
