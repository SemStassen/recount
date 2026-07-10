# Recount

Recount records work performed by people within shared workspaces.

## Language

**Workspace**:
The tenant and ownership scope for all business data in Recount.
_Avoid_: Account, Organization

**User**:
A person with a Recount identity, independent of any Workspace.

**Authentication Account**:
A login credential or external identity linked to a User, independent of any Workspace.
_Avoid_: Account

**Session**:
A User's authenticated interaction with Recount, independent of any Workspace.

**Workspace Member**:
A User's participation in a Workspace and the ownership scope for that User's tracked work.
_Avoid_: Workspace User

**Tracked Time**:
A stable record of a Workspace Member's work interval. It may be assigned to one Project in the same Workspace and is either a Timer or a Time Entry.

**Timer**:
The running state of Tracked Time: it has started but not stopped. A Workspace Member may have at most one Timer.

**Time Entry**:
The completed state of Tracked Time: it has both a start and a stop.
