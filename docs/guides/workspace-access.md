# Workspace access workflows

Use this reference for Workspace creation, membership self-updates, and invitations. [Architecture](../architecture.md#server-execution) owns request authority and lifetime; [the glossary](../../CONTEXT.md) defines product terms.

## Authority and entry points

| Action | Trusted scope | Implementation |
| --- | --- | --- |
| Create/list Workspaces | User, without existing membership | [Workspace runtime](../../packages/runtime-server/src/capabilities/workspace/index.ts) |
| Rename Workspace | Workspace Member | [Shared Workspace operations](../../packages/domain/src/workspace/workspace-operations.ts) |
| Update own username | Workspace Member; target derived from actor | [Shared membership operations](../../packages/domain/src/workspace-member/workspace-member-operations.ts) |
| Invite, revoke, list invitations, list members | Every Workspace role | [Invitation runtime](../../packages/runtime-server/src/capabilities/workspace-invitation/index.ts), member queries |
| Preview invitation | Public, by invitation ID | Recipient queries via the preview RPC group |
| Accept invitation | User with verified matching email; no existing membership required | Recipient operations via `withUserExecution` |

Operations capture `UserActor` or `WorkspaceActor` during request-bound construction; their methods have no actor requirements. Roles are stored, but role-based restrictions are deferred. Query services perform data access without action policy checks. Workspace-bound repositories and queries retain the verified partition.

## Workspace and self-profile updates

Creation uses user-scoped `WorkspaceCreationOperations` and its insert-only repository. It creates the initial Owner and updates the Session's active Workspace using the captured User actor. Renaming uses shared `WorkspaceOperations` and a private server SQL adapter; its Patch changes only the name, not ID or slug.

`WorkspaceMemberOperations.updateSelf` accepts a username Patch and derives membership ID from the actor. It cannot change role, User identity, another membership, or the User's full name. Internal repository/query point reads accept explicit IDs but remain Workspace-scoped; public `get-self` derives the ID from the actor. If membership disappears after authorization, the internal not-found outcome maps to Forbidden. Infrastructure failures map to InternalServerError.

## Invitation acceptance and replacement

`/invite/<ID>/accept` is public. Its preview exposes the Workspace name, invited email, and invitation status/expiry, but not whether the invited email belongs to an existing User. Anonymous visitors see Sign in, with the invited email prefilled and the invitation URL preserved through authentication. The email-code flow handles existing and new Users alike. Public invitation viewing does not require profile completion. Authentication and profile-completion route guards protect application entry; `/user` sits outside the profile guard so incomplete profiles can reach setup. The acceptance page checks profile completion before invoking acceptance. Profile completion resumes the original URL, but does not automatically accept the invitation. Workspace creation and profile setup are outside the workspace-scoped subtree, so an invitee need not create a workspace first. The preview creates no membership; acceptance remains session-protected and requires the matching verified email.

Browser-safe entities and pure rules are shared; Commands and execution are server-owned. State is `pending`, `accepted`, or `revoked`; expiry is derived from `expiresAt`. Re-inviting revokes the pending offer and creates a fresh seven-day link.

Management repositories capture Workspace authority. Recipient persistence has a separate narrow interface for lookup and acceptance before membership exists. Neither owns other capabilities' persistence. The workflow uses `WorkspaceLookupRepository` and `WorkspaceMemberLookupRepository` from modules, with separate runtime SQL adapters. Workspace lookup reports not-found; membership lookup returns optional facts because absence is expected during admission. These ports do not inherit Project/Client/Activity protected-read locking guarantees.

Acceptance uses verified email facts captured in `UserActor`, rather than reloading identity inside the operation. A subsequent request gets a new snapshot. It authorizes the invitation's explicit Workspace, then calls server-owned `WorkspaceMemberCreationOperations.create` with the recipient and Member role. Bootstrap calls the same construction/persistence operation with Owner role. That operation generates the ID and validates the default username; the caller chooses the role, authorizes admission, and owns the outer transaction. Its creation repository remains private.

Membership creation and marking acceptance are atomic. Sequential reacceptance succeeds only when the invitation is accepted and the recipient still belongs to that Workspace; it preserves the existing role.

## Delivery and concurrency limits

Uniqueness constraints remain enforced, but serialization of acceptance, revocation, and replacement is deferred. Concurrent requests can fail rather than reconcile automatically. Email uses best-effort `Mailer` after the current top-level mutation commits; durable delivery, delivery state, and automatic retries are deferred. This is not an outermost-commit guarantee for arbitrary nested callers.

[Lifecycle tests](../../packages/runtime-server/tests/workspace-invitation/lifecycle.test.ts) exercise sequential acceptance, replacement, and rollback. They do not establish native PostgreSQL race outcomes or durable delivery.
