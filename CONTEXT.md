# Product glossary

Use these terms for Recount's product concepts. [Architecture](docs/architecture.md) defines their implementation boundaries.

**Workspace**: The tenant and ownership scope for shared work data in Recount. _Avoid_: Account, Organization

**Workspace Time Zone**: The zone in which billing, reports and Spend count days and months, so every Workspace Member sees the same totals. It starts as the zone of the person who created the Workspace. Tracking and the calendar use each person's own zone.

**User**: A person with a Recount identity, independent of any Workspace.

**Authentication Account**: A login credential or external identity linked to a User, independent of any Workspace. _Avoid_: Account

**Session**: A User's authenticated interaction with Recount, independent of any Workspace.

**Screen Capture**: The collection of new on-screen activity for later review and reconstruction of work. _Avoid_: Recording, when it could mean the stored history rather than collection

**Recorded Activity**: Previously collected on-screen activity belonging to the local OS user on this device, independent of a Recount User, Session, or Workspace. It stays local and supports review and reconstruction of work.

**Capture Enabled**: The on/off setting for Screen Capture belonging to the local OS user on this device, remembered across application launches and independent of the selected Workspace. It expresses whether capture is wanted rather than whether capture is currently running.

**Workspace Member**: A person's participation in one Workspace and the ownership scope for that person's tracked work. A User may have a separate Workspace Member in another Workspace. A Workspace Member manages their own Time Entries. A role with the Manage Time Entries permission also reads, creates, changes and deletes those of every Workspace Member in the Workspace. Time Entry lists stay the Workspace Member's own. An Active Workspace Member belongs to exactly one User. An Inactive Workspace Member keeps the User it had, if any, but that User has no access through it. _Avoid_: Workspace User, Member

**Inactive Workspace Member**: A Workspace Member that nobody can sign in as. It keeps its history and has no Workspace Role. It is a person whose work was imported before they joined, or a person who was suspended or left. Its Workspace Member Links keep the emails the sources had, and a person who was suspended or left keeps their User. An invitation to one of those emails, or to that User's email, records the Inactive Workspace Member. The User who accepts it claims that member, which becomes an Active Workspace Member with the same history and the invitation's role. _Avoid_: Imported Member, Removed Member, Guest, Placeholder User

**Suspend**: An Admin or Owner makes another Active Workspace Member Inactive. The Workspace Member keeps its history and its User. An invitation to that User's email brings them back. A Workspace Member who goes on their own leaves the Workspace instead. _Avoid_: Remove, Deactivate

**Username**: The name a Workspace Member shows in one Workspace. It starts as the first word of the User's full name and can differ in each Workspace. _Avoid_: Display name, Nickname

**Workspace Role**: The Workspace-wide authority assigned to a Workspace Member. Every Active Workspace Member has exactly one built-in Workspace Role: Member, Admin or Owner, each with more authority than the one before. On its own, Member means this role, never a Workspace Member. Team-specific roles are separate.

**Workspace Permission**: Something a Workspace Role allows, such as managing Projects or seeing rates. Each permission has a lowest Workspace Role that grants it. A Member tracks time but does not manage Clients, Projects, Activities, members, billing, Imports or Integrations, and does not see rates, amounts, Project Budgets or Spend. _Avoid_: Capability, Scope

**Workspace Invitation**: An offer that a Workspace Member sends to the person who owns an email address, to join a Workspace as a Member. It gives no access until a User with that verified email address accepts it. An invitation can be accepted or revoked. It expires seven days after it was last sent, and a pending one can be resent. A new invitation to the same email replaces its link.

**File**: Something a Workspace Member uploaded, such as a Workspace logo or a Workspace Member avatar. It belongs to one Workspace. _Avoid_: Upload, Attachment

**Project**: A classification for related work that belongs to exactly one Workspace. A Project may belong to one Client. A Time Entry may be assigned to one Project in the same Workspace. A Project can be archived, and deleted while nothing uses it. It sets whether its time is Billable.

**Client**: A customer that a Workspace does work for. It belongs to one Workspace. Its Hourly Rate applies to its Projects that set none. Many Projects can belong to one Client. _Avoid_: Customer, Company

**Archive**: Keep a Client, Project or Activity and its history, but give it no new work. An archived Client gets no new Projects. An archived Project or Activity gets no new Time Entries. Unarchive reverses it. Delete removes a record only while nothing uses it.

**Billable**: Whether time on a Project is billed to the Client. The Project sets it. Time without a Project is not billable. _Avoid_: Chargeable

**Project Assignment**: The relationship assigning a Time Entry to one Project in the same Workspace.

**Activity**: A reusable classification of the kind of work, such as Design, Development, or Project Management. It belongs to one Workspace and is available across its Projects. A Time Entry can have one Activity. This classification is different from Recorded Activity and from a specific issue or deliverable. _Avoid_: Work Type, Task

**Integration Provider**: An external system that Recount can read from, such as Linear or Float. A Provider defines API behavior but is not Workspace data.

**Integration**: One Workspace's saved, authenticated access to an account in an Integration Provider that the Workspace uses next to Recount, such as Linear. It owns the secret credentials needed to access that provider account. An Admin or Owner connects it and disconnects it. Disconnecting deletes the credentials and keeps the links. An Import Source is never an Integration. _Avoid_: Connected Integration, Connection

**Project Link**: The link from a Project to the external project it came from, identified by its Provider, External Scope, and external project ID. Within a Workspace, an external project links to at most one Project, and a Project has at most one Project Link. The link stays after its Integration is disconnected. It does not enable synchronization or allocate recorded time. Future billing or time exports are separate downstream relationships. _Avoid_: Integration Project

**Workspace Member Link**: The link from a person in an external source, identified by its Provider, External Scope, and external person ID, to one Workspace Member. Many Workspace Member Links can point to the same Workspace Member. It keeps the email the source had for that person. An invitation to that email claims the Inactive Workspace Member. Like a Project Link, it stays after its Integration is disconnected and does not enable synchronization. _Avoid_: Imported Person

**Client Link**: The link from an external client, identified by its Provider, External Scope, and external client ID, to one Client in a Workspace. Many Client Links can point to the same Client. Like a Project Link, it stays after its Integration is disconnected and does not enable synchronization. _Avoid_: Integration Client

**External Scope**: The part of an Integration Provider that its external IDs are unique in, such as a Linear organization or a Toggl workspace. The Provider decides it. Float and Early each use one fixed External Scope, because their IDs are unique across accounts. When credentials reach several, such as a Toggl API token, the user chooses one for an Import. _Avoid_: Workspace, Scope, Account

**Import**: A one-time copy of Projects and Clients from an Integration Provider into a Workspace. From an Import Source, the user picks the records, and its credentials are used only for that Import. An Integration imports all its Projects with its saved credentials. An Import links each record by its external ID, so a second Import skips records that are already linked. Many external clients can link to one Client. It does not synchronize later changes. _Avoid_: Sync

**Import Source**: An Integration Provider that a Workspace moves away from, such as Float. The user starts an Import from it once and does not connect it. Every Import Source is an Integration Provider, but not every Integration Provider is an Import Source.

**Hourly Rate**: The amount of the Workspace currency that one hour of work is worth, set on the Workspace, a Client or a Project. The most specific active one applies on a given day: the Project's own rate, then its Client's, then the Workspace's. The Workspace's rate is the default rate. A rate can change or stop from a calendar day in the Workspace Time Zone, so the next rate up applies again. Each Time Entry uses the rate of the day it started, in the Workspace Time Zone. Billable time is billed at it, and all of a Project's time, billable or not, burns its Project Budget at it. _Avoid_: Price, Fee, Cost rate

**Project Budget**: An amount of the Workspace currency that a Project may spend. It is either one total, or a Retainer that renews every month. It burns with the Project's tracked time at its Hourly Rate, billable or not, plus the Project's Spend. A change of rate applies from its day on, so it does not change what earlier time burned. It is overspent past 100%. _Avoid_: Estimate, Cap

**Retainer**: A Project Budget that renews every calendar month in the Workspace Time Zone, from its first month. Its amount is what the Project may spend in one month. Every month starts again with the full amount. _Avoid_: Recurring budget, Subscription, Allowance

**Retainer Period**: One month of a Retainer. It burns with the Project's time that starts in that month, plus the Project's Spend Shares, split over the days of their Spend. It is worked out on every read and never stored, so a late Time Entry or a corrected past rate updates past months. _Avoid_: Cycle, Occurrence

**Spend**: Money paid for tools, such as AI subscriptions or API usage, entered by hand for a period of whole days in the Workspace Time Zone. It is paid for one Project or one Workspace Member. A Workspace Member's Spend is split across Projects by their time that starts in the period, and that split is an estimate. Spend is never billed to a Client. It may name an archived Project or an inactive Workspace Member, because invoices arrive late. _Avoid_: Expense, Cost

**Spend Share**: The part of a Spend that one Project carries. A Project's Spend is one Spend Share of the whole amount. A Workspace Member's Spend splits into estimated Spend Shares by their time, rounded so they add up to the Spend.

**Unassigned Spend**: The part of a Workspace Member's Spend that no Project carries, because they tracked no Project time in its period. It burns no Project Budget.

**Project Burn**: What a Project has spent so far: its tracked time at its Hourly Rate, plus its Spend. A Project has a Project Burn with or without a Project Budget; with one, the Project Burn carries that Project Budget. One total is overspent once the Project Burn passes it. A Retainer is measured against its Retainer Periods instead. _Avoid_: Usage, Cost

**Billing Settings**: The billing configuration of one Workspace, such as its currency.

**Time Entry**: A stable record of one interval during which a Workspace Member worked. It has a start and an end, and its end is not before its start. It can have zero duration when both are the same instant. It may be assigned to one Project in the same Workspace. It can have Notes, free text about the work. Time Entries can overlap each other, and multiple Time Entries can represent work on the same thing. _Avoid_: Tracked Time

**Work Suggestion**: A proposed, bounded interval of work, read from Recorded Activity. It suggests a Project and an Activity from the existing ones, or leaves them unknown when the evidence is not sufficient. It covers only work that is finished. After it is proposed, only the user's review or a regenerated day changes it. It is not a Time Entry. It becomes a Time Entry only after the user accepts it. The user can also dismiss it.

**Daily Review**: The step where a User accepts or dismisses the Work Suggestions of one day. An optional reminder on workdays asks for it when suggestions are waiting.

**Correction**: A change to a Time Entry made by an authorized Workspace Member other than its owner. It runs the same Command as the owner's change. _Avoid_: Manager Update

**Workspace Command**: A named write made on behalf of a Workspace Member to change data in their Workspace. A client can make a Command directly, or a Command Operation can make one as part of a larger write. A Command is its tag and fields. Whoever makes it supplies the IDs and times the Command carries. Its definition declares its Lane, permissions, refusals and result. **Command** is the short form. Reads, requests that change no Workspace data, and requests made as a User without acting as a Workspace Member are plain RPCs, not Commands. _Avoid_: Mutation

**Lane**: A Command's execution category. `sync` means a Sync Command, which a client delivers through `sync/push` today and a Server-only Operation may also dispatch as nested work. `server-only` means a Server-only Command, which a client delivers through its dedicated RPC and only the server can apply.

**Sync Command**: A Workspace Command designed to be applied to a client's local rows without the server. Today a client delivers it through `sync/push`; a Server-only Operation may also dispatch it as nested work. Local apply is not implemented yet.

**Server-only Command**: A Workspace Command that only the server can apply because it needs server resources or authority. Examples include importing Projects from an external provider, creating a File with a signed upload URL, and suspending a Workspace Member. A client delivers it through its dedicated RPC in an Envelope.

**Command Operation**: The implementation that runs a Command. The dispatcher selects it by the Command's tag. A Sync Command Operation is runtime-agnostic so a client can also run it when local apply exists. A Server-only Command Operation runs only on the server. Code also uses `*Operations` for named writes that do not run Commands.

**Idempotency Key**: A client-generated identifier carried on one write request (a Server-only Command Envelope or a `sync/push` request). A retry uses the same key.

**Envelope**: What carries a Server-only Command to the server: the Command and its Idempotency Key. Whoever delivers the Server-only Command makes its Envelope once, and every retry sends the same Envelope.

**Push**: One `sync/push` request: one Idempotency Key and an ordered group of up to 100 Sync Commands. The group applies all or none.

**Idempotent Response**: The time-limited stored outcome of an applied write request (a Server-only Command RPC or a `sync/push` group). When the same Workspace Member retries the same operation with the same Idempotency Key in that Workspace, the server returns the stored outcome without applying the write again.

**Sync**: How a client and the server keep the data of a Workspace the same. It has two directions. A push sends Sync Commands to the server. A pull, which comes with the row feed, gets the changed rows from the server. Only this meaning uses the word. _Avoid_: Sync for an Integration or an Import
