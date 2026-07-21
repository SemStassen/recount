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
A User's participation in exactly one Workspace and the ownership scope for that User's tracked work. Each Workspace Member belongs to exactly one User.
_Avoid_: Workspace User, Member

**Workspace Role**:
The Workspace-wide authority assigned to a Workspace Member. Every Workspace Member has exactly one built-in Workspace Role: Owner, Admin, or Member. Team-specific roles are separate.

**Project**:
A permanent classification for related work that belongs to exactly one Workspace. Once created, a Project remains available and its metadata may be corrected. Tracked Time may be assigned to one Project in the same Workspace, and a Project may define defaults such as billability.

**Project Assignment**:
The relationship assigning Tracked Time to one Project in the same Workspace.

**Tracked Time**:
A stable record of a Workspace Member's work interval. It may be assigned to one Project in the same Workspace and is either a Timer or a Time Entry. It retains its identity when it transitions from Timer to Time Entry.

**Timer**:
The running state of Tracked Time: it has started but not stopped. A Workspace Member may have at most one Timer.

**Time Entry**:
The completed state of Tracked Time: it has both a start and a stop, and its stop is not before its start. A Time Entry may have zero duration when its start and stop are the same instant.
