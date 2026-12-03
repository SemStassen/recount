---
status: accepted
---

# Workspace Permissions

A Workspace Role grants named Workspace Permissions. The [permission table](../../packages/kernel/src/permission.ts) maps each permission to the lowest role that has it. Roles are ordered: Member, Admin, Owner. The server and the client read the same table, so a check names a permission, never a role.

We rejected role checks at each call site. They spread one product rule over server and UI, where the two drift apart. We also rejected configurable roles and per-Workspace settings. Nobody needs them yet, and they make people configure access before they get value. If they come, only the source of the table changes.

## Enforcement

- Permissions use a canonical `area:action` vocabulary (`catalog:read`, `clients:write`, `projects:write`, `activities:write`, `timeEntries:readOwn`, `timeEntries:writeOwn`, `timeEntries:readAll`, `timeEntries:writeAll`, `economics:read`, `spend:write`, `budgets:write`, `billing:write`, `workspace:write`, `members:write`, `imports:write`, `integrations:write`). Human Workspace Roles and external grants share this single vocabulary.
- `WorkspaceActor` may carry an optional `grantedPermissions` set (for example from an OAuth token). `actorHasPermission` and `requirePermission` intersect the actor's live Workspace Role with `grantedPermissions`, so an external grant can narrow authority (never widen it).
- Every Workspace Command declares its `access` in `WorkspaceCommand`: `workspaceMembersWith(...permissions)`, or `anyWorkspaceMember` when every Workspace Member may run it regardless of grant attenuation. The declaration is required, so each new Command makes the decision.
- A permission names an area and action, not one RPC. An action that changes several areas needs the permission of each. Thus nobody can do through one action what they cannot do directly, also through an API token or an agent.
- A Command that runs other Commands declares every permission they need. An Import from the import assistant needs `imports:write`, `clients:write` and `projects:write`. Import all projects creates no Clients, so it needs only `imports:write` and `projects:write`. The declaration is complete, so the UI and later API tokens and agents can read what an action needs before it runs. Its Operation runs them from its `apply`, inside the dispatcher's transaction, with a dispatch that accepts only the Sync Commands its permissions cover, so an Import that dispatches more than it declares does not compile. A nested transaction is a defect. Each inner Command still checks its own access when it runs. The Import writes Client and Project Links directly through `LinkOperations`. A link decides which record an external one becomes, so linking Clients needs `clients:write` and linking Projects needs `projects:write`, beside `imports:write`; the Import declares them, and the dispatch does not cover links, so only that declaration holds an Import to them.
- The Command Operation checks access. `makeWorkspaceSyncOperation` builds Sync Command Operations. `makeWorkspaceServerOnlyOperation` builds Server-only Command Operations. A Command Operation that skips the builder does not compile. The check runs whether the dispatcher receives the Command from a Push, a dedicated RPC, or another Command Operation such as an Import.
- A Command's rejections are its access's refusals plus the errors its Operation declares. `workspaceMembersWith` carries `AuthorizationError`, `anyWorkspaceMember` carries nothing, so a Command every Workspace Member may run never declares a refusal it cannot get, and the types state this without a rule to remember.
- We check writes on the Command and not at the RPC. Every synced write arrives through one `sync/push` RPC, and internal callers never pass through an RPC.
- Reads are checked where the data leaves the server. A Query calls `requirePermission`, as for rates, Project Budgets, Spend, invitations, Integrations and Import previews. A read that only an admin area uses carries that area's permission. Later, when clients hold local rows, the feed that sends them decides which rows each role receives.
- Who may touch a record is a scope next to the entity, and the repository applies it, like the Workspace partition. `timeEntryScope(actor)` covers the Time Entries of the actor's own Workspace Member, or all of the Workspace's when `actorHasPermission(actor, "timeEntries:writeAll")` holds. `isInTimeEntryScope` checks one row with the same scope. `TimeEntryRepository` filters every read, update and delete on the scope, and refuses to insert a row outside it with `AuthorizationError`. A row outside the scope reads as not found, so a refusal never reveals that it exists, and an Operation cannot forget the rule. The SQL translation of the scope is `timeEntriesInScope(scope)`. Lists stay the Member's own, because they are the Member's own timesheet. `CreateTimeEntry`, `UpdateTimeEntry` and `DeleteTimeEntry` require `timeEntries:writeOwn`, so a read-only external grant cannot mutate entries. A later rule on who may touch a record, such as team leads, joins the scope as a new case.

## Client

- `useWorkspacePermission` reads the role from the signed-in Workspace Member. Routes set `beforeLoad: requireWorkspacePermission(permission)`, which renders not found for everyone else.
- The UI hides what a role cannot use. It does not disable it.
- When a role may not manage an area, the whole area is hidden. A Member sees no Projects, Clients or Activities pages and no Workspace settings, because a read-only list gives them nothing to do. They still pick those records when tracking time. A layout `route.tsx` guards the area, so the pages inside need no checks.
- Hiding concerns navigation only. A Member can still read the member list and the Project, Client and Activity catalogues through the API, because tracking time needs them. Writes are refused by each Command's access. Confidential reads are refused by their Query: rates, Project Budgets, Spend, invitations, Integrations and Import previews.
- `getViewableBillingQuery` returns none when the role cannot see rates, so screens never request data that the server refuses.

## Consequences

- Owner currently has the same permissions as Admin. Owner-only permissions come with their first use.
