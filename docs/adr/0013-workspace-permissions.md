---
status: accepted
---

# Workspace Permissions

A Workspace Role grants named Workspace Permissions. The [permission table](../../packages/kernel/src/policy.ts) maps each permission to the lowest role that has it. Roles are ordered: Member, Admin, Owner. The server and the client read the same table, so a check names a permission, never a role.

We rejected role checks at each call site. They spread one product rule over server and UI, where the two drift apart. We also rejected configurable roles and per-Workspace settings. Nobody needs them yet, and they make people configure access before they get value. If they come, only the source of the table changes.

## Enforcement

- Every Sync Command declares its `permission` in `TaggedCommand`, or `null` when every Workspace Member may push it. The declaration is required, so each new Command makes the decision.
- `SyncCommandOperations` checks the permission before it runs the Operation. A Command with a permission must list `AuthorizationError` first in its rejections, or it does not compile.
- Imports dispatch owner Commands, so an Import runs with the permissions of the person who started it.
- Server-only Operations and Queries call `requirePermission` at their start. Their commands live in runtime-server, and the browser never sees them, so a declaration would give the client nothing.
- Rules about one record stay in the capability policy, such as "only your own Time Entries". They can combine with a permission.

## Client

- `useWorkspacePermission` reads the role from the signed-in Workspace Member. Routes use `hasWorkspacePermission` in `beforeLoad` and redirect when it is false.
- The UI hides what a role cannot use. It does not disable it.
- When a role may not manage an area, the whole area is hidden. A Member sees no Projects, Clients or Activities pages and no Workspace settings, because a read-only list gives them nothing to do. They still pick those records when tracking time. A layout `route.tsx` guards the area, so the pages inside need no checks.
- `getViewableBillingQuery` returns none when the role cannot see rates, so screens never request data that the server refuses.

## Consequences

- Owner currently has the same permissions as Admin. Owner-only permissions come with their first use.
- The Command Log holds the input of every Command, including rates. A future log reader must hide Commands whose data the reader's role cannot see.
