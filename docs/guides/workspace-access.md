# Workspace access

This guide covers Workspace creation, Workspace Member self-updates, invitations, suspension and leaving. For request authority, refer to [architecture](../architecture.md#server-execution).

## Authority and entry points

| Request | Trusted scope | Implementation |
| --- | --- | --- |
| Create/list Workspaces | User, without an existing Workspace Member | [Workspace runtime](../../packages/runtime-server/src/capabilities/workspace/index.ts) |
| Rename Workspace | Admin or Owner (`manageWorkspace`) | [Shared Workspace operations](../../packages/domain/src/workspace/workspace-sync-operations.ts) |
| Update own username | Workspace Member. The actor gives the target. | [Shared Workspace Member operations](../../packages/domain/src/workspace-member/workspace-member-sync-operations.ts) |
| Send, resend, revoke, list invitations | Admin or Owner (`manageWorkspaceMembers`) | [Invitation runtime](../../packages/runtime-server/src/capabilities/workspace-invitation/index.ts) |
| Leave Workspace | Every Workspace role. The actor gives the target. | [Workspace Member Server-only Operations](../../packages/runtime-server/src/capabilities/workspace-member/workspace-member-server-only-operations.ts) |
| Suspend a Workspace Member | Admin or Owner (`manageWorkspaceMembers`), with a role at least as high as the target's | Workspace Member Server-only Operations |
| Change a role | Admin or Owner (`manageWorkspaceMembers`), up to its own role, for a Workspace Member whose role is not above its own | Workspace Member Server-only Operations |
| List Workspace Members | Every Workspace role | Workspace Member queries |
| Preview invitation | Public, by invitation ID | Recipient queries via the preview RPC group |
| Accept invitation | User with a verified matching email. No Workspace Member is necessary. | [Invitation Recipient Operations](../../packages/runtime-server/src/capabilities/workspace-invitation/workspace-invitation-recipient-operations.ts) via `withUserExecution` |

Workspace Permissions restrict actions by role ([ADR-0013](../adr/0013-workspace-permissions.md)). Query services check no action policy, except for rates, Project Budgets and Spend (`viewRates`), pending invitations (`manageWorkspaceMembers`), Integrations (`manageIntegrations`) and Import previews (`manageImports`).

## Invitations

`/invite/<ID>/accept` is public. Its preview shows the Workspace name, the invited email and the status. It does not show if that email has an account.

- An anonymous visitor signs in with the email filled in, and the URL stays. After profile setup, the page returns to the invitation. It does not accept automatically.
- Acceptance needs a session with the matching verified email, and no Workspace of its own.
- A new invitation to the same email revokes the pending one. Resending keeps the link and gives it seven new days.
- An invitation to the email of an Inactive Workspace Member records that member (`findWorkspaceMemberForEmail`, Active before Inactive). Acceptance claims it, with its history and the invitation's role. A member without a User is found by its link emails. A suspended member, or one that left, is found only by the email of its User.
- A User who is already an Active Workspace Member keeps the existing role.

Acceptance, revocation and replacement serialize under the Workspace write order (`Transaction.withTransaction` for acceptance, `WorkspaceTransaction.withTransaction` for revocation and replacement). Uniqueness constraints guard the rows as a second check.

## Suspension, leaving and roles

`LeaveWorkspace`, `SuspendWorkspaceMember` and `ChangeWorkspaceMemberRole` are Server-only Commands. A device cannot apply a change to Workspace access on its own. Each transition holds its own rule (`leaveWorkspace`, `suspendWorkspaceMember`, `claimWorkspaceMember`, `changeWorkspaceMemberRole`).

```mermaid
stateDiagram-v2
    [*] --> Active: create Workspace, or accept an invitation without a Workspace Member to claim
    [*] --> Inactive: Import (no User)
    Active --> Inactive: leaveWorkspace, suspendWorkspaceMember
    Inactive --> Active: claimWorkspaceMember (accept an invitation)
```

- An Inactive Workspace Member keeps its User and its Time Entries. Access checks read only Active Workspace Members.
- A Workspace keeps at least one Owner. The last Owner cannot leave or take a lower role. To hand over, an Owner makes another member an Owner first.
- The members table offers `assignableWorkspaceRoles` and does not apply the last-Owner rule, so the server refuses that case with a message.
- Leave, suspension and a role change read the actor's own row inside their transaction. Other requests that are in flight complete with the old access.
- A suspended User gets an email after the commit. Mail is best-effort, with no retries. Leaving sends no email.
- Deleting a User sets `user_id` to null, which the status check refuses for an Active member. So a User leaves every Workspace before deletion.
