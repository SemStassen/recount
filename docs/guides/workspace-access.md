# Workspace access

This guide covers Workspace creation, membership self-updates, invitations and removal. For request authority, refer to [architecture](../architecture.md#server-execution).

## Authority and entry points

| Action | Trusted scope | Implementation |
| --- | --- | --- |
| Create/list Workspaces | User, without existing membership | [Workspace runtime](../../packages/runtime-server/src/capabilities/workspace/index.ts) |
| Rename Workspace | Admin or Owner (`manageWorkspace`) | [Shared Workspace operations](../../packages/domain/src/workspace/workspace-operations.ts) |
| Update own username | Workspace Member. The actor gives the target. | [Shared membership operations](../../packages/domain/src/workspace-member/workspace-member-operations.ts) |
| Invite, resend, revoke, list invitations | Admin or Owner (`manageMembers`) | [Invitation runtime](../../packages/runtime-server/src/capabilities/workspace-invitation/index.ts) |
| Leave Workspace | Every Workspace role. The actor gives the target. | [Member management runtime](../../packages/runtime-server/src/capabilities/workspace-member/workspace-member-management-operations.ts) |
| Remove member | Admin or Owner (`manageMembers`), with a role at least as high as the target's | Member management runtime |
| Change a role | Admin or Owner (`manageMembers`), up to its own role, for a Member whose role is not above its own | Member management runtime |
| List members | Every Workspace role | Member queries |
| Preview invitation | Public, by invitation ID | Recipient queries via the preview RPC group |
| Accept invitation | User with a verified matching email. No membership is necessary. | Recipient operations via `withUserExecution` |

Operations capture `UserActor` or `WorkspaceActor` when they are built for the request. Their methods have no actor requirements. Workspace Permissions restrict actions by role ([ADR-0013](../adr/0013-workspace-permissions.md)). Query services access data without action policy checks, except rates, Project Budgets and Spend (`viewRates`), pending invitations (`manageMembers`), Integrations (`manageIntegrations`) and Import previews and external scopes (`manageImports`). Workspace-bound repositories and queries keep the verified partition.

## Workspace and self-profile updates

Creation uses the user-scoped `WorkspaceCreationOperations` and its insert-only repository. It creates the initial Owner. It uses the captured User actor to update the active Workspace of the Session. Rename uses the shared `WorkspaceOperations` and a private server SQL adapter. Its Patch changes only the name, not the ID or the slug.

`WorkspaceMemberOperations.updateSelf` accepts a username Patch. It gets the membership ID from the actor. It cannot change the role, the User identity, a different membership, or the full name of the User.

- Internal repository and query point reads accept explicit IDs, but they stay Workspace-scoped. The public `get-self` gets the ID from the actor.
- If the membership disappears after authorization, the internal not-found outcome maps to Forbidden.
- Infrastructure failures map to InternalServerError.

## Invitation acceptance and replacement

`/invite/<ID>/accept` is public. Its preview shows the Workspace name, the invited email and the status. It does not show if that email has an account.

- An anonymous visitor signs in with the email filled in, and the URL stays. The email-code flow is the same for new and existing Users.
- The page requires a completed profile before acceptance. `/user` is outside the profile guard, so the user can get to the setup. After setup, the page returns to the invitation. It does not accept automatically.
- An invitee does not need to create a Workspace first.
- Acceptance requires a session with the matching verified email.

Browser-safe entities and pure rules are shared. The server owns Commands and execution. The state is `pending`, `accepted` or `revoked`. Expiry comes from `expiresAt`. A new invitation to the same email revokes the pending offer and creates a new seven-day link. Resending a pending invitation, also an expired one, keeps its link, gives it seven new days and sends the email again.

Management repositories capture Workspace authority. Recipient persistence has a separate narrow interface for lookup and acceptance before the membership exists. Neither owns the persistence of other capabilities. The workflow uses `WorkspaceLookupRepository` and `WorkspaceMemberLookupRepository` from the modules, with separate runtime SQL adapters.

- Workspace lookup reports not-found.
- Membership lookup returns optional facts, because absence is expected during admission. When an invitation is sent, the domain picks the Member for its email with `findWorkspaceMemberForEmail` (Active before Inactive). An Inactive match is recorded on the invitation. Lookup finds an Inactive Member without a User by its link emails. It finds a removed Member by the email of its User only, because only that User claims it again.

Acceptance uses the verified email facts that `UserActor` captured. It does not load the identity again inside the operation. The next request gets a new snapshot. Acceptance does these steps:

1. Authorizes the explicit Workspace of the invitation.
2. Stops if the User is already an Active Member of that Workspace. It keeps the existing role.
3. Otherwise, calls the server-owned `WorkspaceMemberCreationOperations.admit` with the recipient, the Member role and the Inactive Member to claim: the User's own, else the one that the invitation records. That operation reads the Inactive Member. If it is still Inactive and belongs to no other User, the User claims it, with its ID, username and history. The claim takes the invitation's role, never an earlier one. A concurrent acceptance of another invitation for the same Member waits for the Workspace write order, then finds it Active. Without a claim, the operation creates a Member.

Bootstrap calls `WorkspaceMemberCreationOperations.create` with the Owner role. A created Member gets a generated ID and a validated default username. The caller chooses the role, authorizes admission, and owns the transaction. Its creation repository stays private.

Membership creation or claim and the acceptance mark are atomic. A second acceptance succeeds only if the invitation is accepted and the recipient is still an Active Member of that Workspace. It keeps the existing role.

## Removal

Two server-only Commands make an Active Member Inactive: `LeaveWorkspace` for the actor's own Member, and `RemoveWorkspaceMember` for another one. They are server-only like invitations, because a change of access must never replay from a device. Both keep the Member, its Time Entries and its Command Log rows. The Member keeps its User. Access checks read only Active Members, so that User has no access. A new invitation claims the same Member again. `leaveWorkspace`, `removeWorkspaceMember` and `claimWorkspaceMember` are the only transitions between the two variants. Each holds its own rule, so no caller can change a status without the check: the last Owner cannot leave, removal needs `canRemoveWorkspaceMember`, and a claim gives nothing for a Member that is Active or belongs to another User.

```mermaid
stateDiagram-v2
    [*] --> Active: create Workspace, or accept an invitation without a Member to claim
    [*] --> Inactive: Import (no User)
    Active --> Inactive: leaveWorkspace, removeWorkspaceMember
    Inactive --> Active: claimWorkspaceMember (accept an invitation)
```

- Every Member may leave. Removing needs `manageMembers`, and a role at least as high as the target's. Nobody removes their own Member; that is leaving.
- A Workspace always keeps at least one Owner. The last Owner cannot leave or take a lower role. Removing cannot take the last Owner, because only another Owner removes an Owner.
- Leaving or removing an Inactive Member changes nothing.
- After a removal commits, the removed User gets an email that names the Workspace. Delivery is best-effort. Leaving sends no email.
- The member list gives every Member the emails that an invitation can claim an Inactive Member with. These are its link emails while it has no User, and the email of its User after that.
- A request resolves its actor before its transaction. Leave, removal and a role change therefore read the actor's own row inside the transaction and decide by it. Other requests rely on the actor resolved at their start, so one that is in flight during a removal still completes.

Deleting a User sets `user_id` to null. The status check refuses that for an Active Member, so a User leaves every Workspace before deletion. After deletion the Member has no User, so an invitation to one of its link emails claims it, like an imported Member.

## Roles

The server-only `ChangeWorkspaceMemberRole` Command changes the role of an Active Member. It is server-only for the same reason as removal. The pure `changeWorkspaceMemberRole` transition holds the rules:

- The actor needs `manageMembers`. `assignableWorkspaceRoles` gives the roles that the actor can give: every role up to its own, for a Member whose role is not above its own. The members table offers the same list. It does not apply the last-Owner rule, so the last Owner sees lower roles and the server refuses them.
- A Workspace can have more than one Owner. To hand a Workspace over, an Owner makes another Member an Owner, and then takes a lower role or leaves.
- An actor can lower its own role. The last Owner cannot.
- An Inactive Member has no role, so the Command reports it as not found.
- A request that is in flight during the change completes with the old role, except leave, removal and a role change. The next request has the new one.

## Delivery and concurrency limits

Uniqueness constraints are enforced. Serialization of acceptance, revocation and replacement is deferred. Concurrent requests can fail. They do not reconcile automatically.

Email uses the best-effort `Mailer` after the current top-level mutation commits. Durable delivery, delivery state and automatic retries are deferred.
