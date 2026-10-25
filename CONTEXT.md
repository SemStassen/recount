# Product glossary

Use these terms for Recount's product concepts. [Architecture](docs/architecture.md) defines their implementation boundaries.

**Workspace**: The tenant and ownership scope for shared work data in Recount. _Avoid_: Account, Organization

**User**: A person with a Recount identity, independent of any Workspace.

**Authentication Account**: A login credential or external identity linked to a User, independent of any Workspace. _Avoid_: Account

**Session**: A User's authenticated interaction with Recount, independent of any Workspace.

**Screen Capture**: The collection of new on-screen activity for later review and reconstruction of work. _Avoid_: Recording, when it could mean the stored history rather than collection

**Recorded Activity**: Previously collected on-screen activity belonging to the local OS user on this device, independent of a Recount User, Session, or Workspace. It stays local and supports review and reconstruction of work.

**Capture Enabled**: The on/off setting for Screen Capture belonging to the local OS user on this device, remembered across application launches and independent of the selected Workspace. It expresses whether capture is wanted rather than whether capture is currently running.

**Workspace Member**: A User's participation in one Workspace and the ownership scope for that User's tracked work. A User may have a separate Workspace Member in another Workspace. In the minimum product, Time Entry lists, the running Timer, and every change are limited to the owning Workspace Member, while any Workspace Member may read a Completed Time Entry in the same Workspace by its ID. Each Workspace Member belongs to exactly one User. _Avoid_: Workspace User, Member

**Workspace Role**: The Workspace-wide authority assigned to a Workspace Member. Every Workspace Member has exactly one built-in Workspace Role: Owner, Admin, or Member. Team-specific roles are separate.

**Workspace Invitation**: A Workspace Member's offer for the person owning an email address to join a Workspace as a Member. It grants no access until accepted by a User with that verified email address. An invitation may be accepted or revoked and expires after seven days; re-inviting replaces its link with a new invitation.

**Project**: A permanent classification for related work that belongs to exactly one Workspace. Once created, a Project remains available and its metadata may be corrected. A Time Entry may be assigned to one Project in the same Workspace, and a Project may define defaults such as billability.

**Project Assignment**: The relationship assigning a Time Entry to one Project in the same Workspace.

**Activity**: A reusable classification of the kind of work performed, such as Design, Development, or Project Management, belonging to one Workspace and available across its Projects. A Time Entry may have one Activity; this classification is distinct from Recorded Activity and from a specific issue or deliverable. _Avoid_: Work Type, Task

**Integration Provider**: An external system that Recount can connect to, such as Linear. A Provider defines API behavior but is not Workspace data.

**Connected Integration**: One Workspace's authenticated connection to an account in an Integration Provider. It owns the secret credentials needed to access that provider account.

**Integration Project**: An external project identified by its Provider, source scope, and external project ID. Within a Workspace, it corresponds to at most one Project, and a Project has at most one Integration Project. This upstream relationship outlives a Connected Integration; it does not itself enable synchronization or allocate recorded time. Future billing or time exports are separate downstream relationships.

**Time Entry**: A stable record of one interval during which a Workspace Member worked. It may be assigned to one Project in the same Workspace and is either a Timer or a Completed Time Entry. It retains its identity when it changes from Timer to Completed Time Entry. _Avoid_: Tracked Time

**Timer**: The live form of a Time Entry. It has a start and no stop. At any given time, a Workspace Member may have at most one Timer. Stopping a Timer changes it into a Completed Time Entry without changing its identity. Continuing the same work later starts a new Timer with a new identity rather than resuming the stopped Time Entry.

**Completed Time Entry**: A bounded Time Entry. It has both a start and a stop; its stop is not before its start, and it may have zero duration when both are the same instant. Stopping bounds the recorded interval but does not assert that the underlying work is complete. A Completed Time Entry may be created manually or by stopping a Timer, with no lasting distinction between those origins. Completed Time Entries may overlap each other or a Timer. Work on the same thing may be represented by multiple Time Entries. _Avoid_: Stopped Time Entry

**Work Suggestion**: A proposed bounded work interval with inspectable supporting evidence and suggested classifications drawn from existing Projects and Activities, or left unknown when evidence is insufficient. It covers only work that has finished, so it changes after being proposed only through the user's review or by regenerating the day. It is not a Time Entry and requires the user's approval before becoming recorded time.

**Correction**: A traceable change to a Time Entry made by an authorized Workspace Member other than its owner. It records a reason and is distinct from an owner’s Update. _Avoid_: Manager Update
