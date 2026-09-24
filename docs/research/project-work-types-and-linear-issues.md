# Activities and Linear issue links

Researched 23 September 2026; revised 24 September 2026 to include current Rize, Memtime, and EARLY behavior and explicit relationship cardinalities. Scope: product documentation, firsthand user feedback, Linear's API documentation, and Recount's current source. This is a product recommendation, not an implementation specification or an accepted architecture decision.

**Parallel-AI follow-up:** [An opinionated time tracker for parallel human and AI work](/Users/semstassen/projects/personal/recount/docs/research/parallel-ai-work-and-time-accounting.md) revisits naming, multiplicity, and overlap. It proposes separate human-time and agent-run histories, replacing the sum-of-overlapping-entry-durations headline below with overlap-aware personal totals. Workspace-level scope remains the agreed v1 direction; Activity versus Label and multiplicity are under renewed discussion, not final merely because this report previously described them as agreed.

## Agreed naming and v1 scope — 24 September 2026

The user selected **Activity** as the classification name and **workspace-level activities** for v1. Every project can use the workspace's activities. There are no project-specific activities, allowlists, or inheritance settings in this first version. Earlier references to “work type” below describe this same concept; competitor terminology is retained when discussing their products.

Longer term, the desired direction is inherited workspace activities plus custom activities scoped to a project, inspired by scoped label systems. This supersedes the earlier suggestion that future project customization should only be an allowlist. Name collisions, overrides, and cross-project grouping of custom activities remain future design decisions; matching names alone should not imply shared identity. This records the requested direction, not a verified claim about Linear's exact label scopes.

For v1: Workspace → Activity is **1:many**; Activity → Time Entry is **1:many**, with each entry assigned **0..1** activity. Projects and activities have **many:many usage through time entries**, without a separate project-activity configuration relationship. Other recommendations in this report remain proposals.

**Revised recommendation: give each time entry an optional Project, Work type, and Linear issue, with workspace-wide work types such as Design, Development, and Project Management. Make reviewing captured activity into useful entries the primary desktop workflow.** Linear should own the issue's title, status, and lifecycle; Recount should own recorded time and its classification.

The modern products strengthen the separation of work type from task, but change the emphasis of the first version. Build fast review, correction, splitting, and issue linking alongside classification. Make all work types available across projects initially, instead of requiring configuration on every project. Support several Linear projects mapping into one Recount project from the outset; keep each source project's default destination unambiguous. The exact cardinalities are in section 1.1.

The distinction matters because the same issue can involve design, development, and coordination. A project meeting can also be legitimate work without a corresponding issue. Calling both of these concepts “tasks” makes those cases unnecessarily difficult.

## 1. The model I recommend

| Dimension | Question it answers | Example | Proposed behavior |
| --- | --- | --- | --- |
| Project | What body of work is this for? | Website redesign | Existing Recount project; can aggregate several mapped Linear projects |
| Work type | What kind of work did I do? | Design, Development, Project Management | Shared workspace catalog, available across projects by default |
| Linked issue | Which specific work item did this advance? | WEB-142: Redesign checkout | Optional structured reference to a Linear issue |
| Note | What happened during this session? | Reviewed mobile checkout variants | Optional human explanation |

Use **Activity** in the interface. Keep **Recorded Activity** explicit when referring to captured computer usage so it is distinguishable from this deliberate classification. Reserve “Issue” for Linear items; defer a separate local task manager until users demonstrate a need for one.

Illustrative entries:

| Project          | Work type          | Linked issue           | Time       |
| ---------------- | ------------------ | ---------------------- | ---------- |
| Website redesign | Design             | WEB-142                | 45 minutes |
| Website redesign | Development        | WEB-142                | 90 minutes |
| Website redesign | Project Management | None — weekly planning | 30 minutes |

This produces 165 minutes for the project, 135 minutes for WEB-142, and separate totals for each work type. Each entry contributes its duration once to each relevant report. Work type belongs on the entry: making it a permanent property of the issue would prevent this breakdown.

### 1.1 Recommended cardinalities

These are **Recount design proposals**, not claims about competitors' database schemas. `0..1` means optional, at most one; `0..many` includes none. Each row states both directions so optionality is explicit.

| Relationship | For one item on the left | For one item on the right | Shape and reason |
| --- | --- | --- | --- |
| Workspace → Project | 0..many projects | Exactly 1 workspace | 1:many; existing ownership boundary |
| Workspace → Work type | 0..many work types | Exactly 1 workspace | 1:many; Design has one shared identity within a workspace |
| Workspace Member → Time entry | 0..many entries | Exactly 1 owning member | 1:many; collaborators record their own time, even on the same issue |
| Project → Time entry | 0..many entries | 0..1 project | 1:many with optional project; capture can remain unassigned |
| Work type → Time entry | 0..many entries | 0..1 work type | 1:many with optional work type; totals partition cleanly, including Unclassified |
| Linked Linear issue → Time entry | 0..many entries | 0..1 primary issue | 1:many with optional issue; split time that needs distinct issue allocations |
| Project ↔ Work type | 0..many work types used | 0..many projects using it | many:many **through entries**; no project-owned copies of Design |
| Linear issue ↔ Work type | 0..many work types used | 0..many issues worked on | many:many **through entries**; no fixed issue-to-work-type relationship |
| Recount project → mapped Linear project | 0..many source projects | 0..1 default Recount project, within a Recount workspace | 1:many mapping; one engagement can cover several Linear delivery projects |
| Source Linear project → source Linear issue | 0..many issues | 0..1 current source project | External membership, distinct from Recount's historical entry allocation |
| Recount workspace → connected Linear organization | 0..many source organizations | 0..many Recount workspaces may connect independently | many:many overall, with a workspace-scoped source identity |
| Workspace-scoped source issue identity ↔ local issue reference | 0..1 cached reference | Exactly 1 source issue identity | Optional 1:1 representation; one issue must not become multiple local identities after reconnect |

**Project/activity configuration is separate from recorded usage and absent in v1.** All active workspace activities are available everywhere. The longer-term direction is inherited workspace activities plus project-specific additions, rather than requiring project allowlists. Changes in availability must preserve historical entries.

**No strict 1:1 project-to-Linear-project constraint.** For example, Recount's “Acme website” can map to Linear's “Checkout,” “CMS,” and “Launch.” Each of those source projects suggests that single Recount project. If one source project really serves two engagements, keep its automatic mapping unset and choose the entry's destination explicitly. Do not solve the ambiguity by allocating all its time twice.

**No required Project → Issue → Entry chain.** The entry stores its own project assignment and issue reference. Issue membership supplies a suggestion, not ownership of past time. A projectless issue can be linked, and moving an issue in Linear does not move yesterday's entries. Consequently, the historical Recount-project/issue relationship can be many:many through entries, even though each entry has at most one of each.

**Optional fields remain independent.** An entry can have a work type with no project, a project without an issue, or an issue while its Recount project is still unresolved. Validate workspace and access consistency, not an artificial completeness rule. A linked issue is evidence of context; it does not change the recorded owner or imply that the issue's assignee did the work.

There is no native Recount Task entity in the proposed first release. A local Linear issue reference is a projection of external work, not a second editable task. If local tasks become necessary later, start with Task → Time entry as 1:many and Project → local Task as 1:many with an optional project. Linking a local task to an external issue would be a separate decision, not an extra mandatory level added now.

### 1.2 Capture and review relationships

Recorded Activity is already defined in Recount as local OS-user data, independent of a workspace. Do not assign each raw observation to a project or workspace merely because an algorithm suggested one. A time entry is the member-owned assertion of work that results from review or manual input. See the existing [glossary](/Users/semstassen/projects/personal/recount/CONTEXT.md) and [ADR-0007](/Users/semstassen/projects/personal/recount/docs/adr/0007-separate-capture-intent-from-history-availability.md).

| Relationship | Recommended cardinality | Meaning |
| --- | --- | --- |
| Recorded Activity ↔ Time entry evidence | Optional many:many, if provenance is retained | One entry may summarize many observations; one observed interval may support several split entries. Manual entries need no observations. Evidence links do not allocate duration. |
| Proposed interval → classification candidates | 1:0..many candidates | Several project/issue candidates can be considered, but selection still resolves to at most one per dimension. |
| Review draft ↔ resulting entries | Potentially many:many lineage, not required MVP storage | Splitting one draft can produce several entries; merging several drafts can produce one. Avoid a hard 1:1 dependency. |

These relationships do not require uploading raw observations or building provenance tables immediately. For the first increment, local review can simply create explicit server-owned entries. Deleting local activity must not delete accepted time. If automated drafts are introduced, exclude them from actual-time reports until accepted; manual saved entries are already explicit user intent.

Recount's glossary currently permits overlapping completed entries. Automated suggestions should flag overlap with existing entries to avoid accidental duplication. The original proposal here summed included durations and displayed elapsed coverage separately. The [parallel-AI follow-up](/Users/semstassen/projects/personal/recount/docs/research/parallel-ai-work-and-time-accounting.md) now recommends the union of human intervals as the personal-time headline, with unresolved allocation conflicts shown explicitly and agent durations kept separate. This is a proposed reporting change, not a prohibition on retaining overlapping source entries. A split must preserve the original duration, and an ambiguous overlapping merge needs review.

## 2. What similar apps teach us

| App | Documented approach | Lesson for Recount |
| --- | --- | --- |
| Rize | Current guidance separates task/project/client hierarchy from labels describing the nature of work. Its desktop review flow supports suggested entries and corrections. | Work type should be an independent classification, and review should be a primary product surface. |
| Memtime | Captured activity can be transformed into time entries or combined into larger intervals. Its team product keeps raw activity local while confirmed project entries sync. | Raw evidence and reportable time have different ownership and lifecycles. |
| EARLY | Activities can represent work types, projects, or clients; tags add another dimension. | Flexibility helps personal use, but a shared product benefits from choosing and explaining a consistent convention. |
| Harvest | Account-wide tasks can be added to projects, with defaults and project-specific configuration. Its API examples include Graphic Design and Business Development. | Reusable service categories are an established pattern. A project's available categories do not need to be independent copies. |
| Clockify | Tasks categorize activity inside a project; descriptions can identify specific work. Tasks can also be completed as to-dos. | One name is serving two lifecycles: an ongoing category and a completable deliverable. Separate them. |
| Toggl 2.0 | Time logs can carry project, task, and tag independently; its vocabulary distinguishes tasks from time logs. | Separate classification dimensions are viable. Be careful comparing current 2.0 behavior with older Track feedback. |
| Timely | Its Linear sync lets users search and attach existing issues as references without importing them as Timely Tasks. Sync is currently one-way into Timely. | Linking time to externally managed work does not require building a duplicate task manager. |
| Timing | Its Mac integration suggests Linear issue titles when creating time entries and can publish time summaries as issue attachments. Imports are limited to assigned issues. | A desktop time-review workflow is a close precedent; an assigned-only list would miss review and collaboration work. |

Sources: [Harvest project tasks](https://support.getharvest.com/hc/en-us/articles/360048686831-Create-and-duplicate-projects), [Harvest task API](https://help.getharvest.com/api-v2/tasks-api/tasks/tasks/), [Clockify tasks](https://clockify.me/help/projects/working-with-tasks), [Toggl vocabulary](https://docs.toggl.com/toggl-2.0-vocabulary), [Timely Linear sync](https://www.timely.com/help/handbook/integrations/linear-sync/), [Timing Linear integration](https://timingapp.com/help/linear).

Modern-product sources: [Rize walkthrough](https://rize.io/guides/rize-walkthrough), [Memtime entry creation](https://knowledgebase.memtime.com/en/creating-time-entries-in-memtime), [Memtime Projects privacy boundary](https://knowledgebase.memtime.com/en/what-is-memtime-projects), [EARLY classification guidance](https://support.early.app/en/articles/2519222-what-should-i-track).

Memtime's Projects Private documentation also describes separate **Activity Types**, with defaults and optional required selection. This independently supports the work-type dimension; its documentation does not establish that an entry can have arbitrarily many activity types. [Memtime Activity Types](https://knowledgebase.memtime.com/en/how-to-create-activity-types-in-memtime-projects).

### What Rize changes in this recommendation

Rize's current walkthrough calls the nature-of-work dimension **Label**, distinct from tasks with assignees and due dates. It describes one label per entry and allows disabling unneeded client/project/task levels. This supports a deliberate single work-type choice for Recount, with Unclassified allowed rather than forced guessing. Rize's MCP update contract also exposes scalar `project_id`, `task_id`, and `label_id`; plural IDs in search filters should not be mistaken for multi-assignment. [Rize walkthrough](https://rize.io/guides/rize-walkthrough), [Rize MCP reference](https://docs.rize.io/mcp/tools).

Rize's review panel shows supporting activity, explanations and confidence for suggestions, plus split/merge actions. Its AI guidance also describes controlling how deeply it attempts classification. **Revision:** Recount should support conservative suggestions during review, including stopping at “Development on Acme” when the issue is unclear. Defer unattended assignment, not the entire assisted-review experience. [Rize review panel](https://docs.rize.io/automatic-tracking/time-entry-inbox), [Rize AI controls](https://docs.rize.io/automatic-tracking/ai-features).

Rize advertises importing Linear issues and writing completed time back. That makes issue-level integration a relevant modern expectation. However, the product page does not establish the exact write-back representation or recovery guarantees. Recount should state its initial search/link capability clearly and treat reliable write-back as a subsequent increment. [Rize integrations](https://www.rize.io/features/integrations).

Its integration documentation is more specific about the incoming side: assigned issues appear as Rize tasks, source titles/statuses stay updated, and Linear issue names cannot be edited in Rize. Recount should similarly preserve Linear's authority while supporting a broader authorized search for work such as reviewing somebody else's issue. [Rize Linear documentation](https://docs.rize.io/integrations/linear).

Do not copy Rize's deployment assumptions wholesale: its AI documentation describes server-side processing of activity metadata. Recount's current Recorded Activity boundary is local. Any cloud inference or sharing of source context needs a separate policy decision; start with local review and explicit entry submission. [Rize AI processing](https://docs.rize.io/automatic-tracking/ai-features), [Recount ADR-0007](/Users/semstassen/projects/personal/recount/docs/adr/0007-separate-capture-intent-from-history-availability.md).

**Changed decisions:** work types available globally by default; capture-to-review as the main desktop path; assisted matching earlier; 1:many source-project mapping immediately. **Retained decisions:** optional single primary issue per entry, separate work type, preserved historical allocations, no duplicate task manager, and staged write-back. These are design judgments informed by the products, not measured proof that one workflow wins.

Harvest also demonstrates why “integration” needs a precise definition. Its Linear extension prepopulates an issue reference and remembers the selected Harvest project/task, but does not synchronize the project/task catalogs and does not work inside Linear's desktop app. Recount should offer issue linking in its own entry editor, independently of browser extension buttons. [Harvest's Linear integration FAQ](https://support.getharvest.com/hc/en-us/articles/28496481447565-Linear-Track-time-from-Linear-issues).

## 3. What people actually complain about

These are concrete failure cases, not evidence of how frequently users encounter them. Dates identify the reported experience; historical complaints do not establish that the same limitation still exists today.

### Current Rize feedback: automation still needs context and correction

Rize's own feedback board adds recent firsthand examples checked on 24 September 2026. The pages expose inconsistent relative dates across cached views, so no exact posting date is inferred here.

| Reported experience | What Recount should do differently |
| --- | --- |
| Robert Vida reports inaccurate suggestions when Zoom and Codex expose insufficient meeting/chat metadata. [Incomplete Metadata](https://feedback.rize.io/p/incomplete-metadata) | Show the evidence, allow an unknown issue, and reduce confidence when context is generic. More captured data does not by itself establish intent. |
| Tim Daff requests a quick way to note what he is working on so automatic interval splitting improves. [Quick-capture intent](https://feedback.rize.io/p/quick-capture-tasks-i-am-working-on-during-a-particular) | Offer a lightweight “Working on WEB-142” hint. It can guide suggestions without being treated as proof that every subsequent minute belongs there. |
| Edi Bouazza says Linear issue search works by title and asks for identifier search. [Rize feedback board, “Search task by Linear issue ID”](https://feedback.rize.io/) | Support identifier, title, and pasted URL from the first issue picker. |
| Arkadiusz Celarski requests bulk cleanup of projects/tasks remaining after disconnecting Asana. [Rize feedback board, “Bulk removal of projects and tasks imported from Asana”](https://feedback.rize.io/) | Provide bulk hiding of disconnected source choices while preserving references used by historical entries. Disconnect and erase history must be separate actions. |

These are reports and feature requests, not independently reproduced bugs. They change the emphasis: the modern failure mode is often **incorrect or costly-to-correct automatic allocation**, in addition to the older problem of too much manual classification. Track correction rate and review effort, not just the percentage of entries automatically filled.

### Duplicate categories just to get the right report

A Toggl user tracked the internal customer as project and work type as tag. In December 2024, they could not produce the desired day-by-tag pivot. Their workaround required identically named tasks in every project. [Firsthand report and support reply](https://community.toggl.com/t/pivot-table-of-date-x-tag/529).

**Avoidance:** one workspace identity for “Design,” available across projects. Ship cross-project activity reporting with the feature. Do not leave users to discover after weeks of tracking that they chose a field the reporting system cannot group by.

### Repeating the same classification on every entry

In February 2025, a user requested project/task tag defaults with an entry override. An October reply described manual tagging across dozens of projects as “needlessly tedious.” [Firsthand requests](https://community.toggl.com/t/ability-to-add-tags-to-projects-and-tasks/1271).

**Avoidance:** offer recent choices and remembered project/issue selections. Make suggested values visible and editable. A preference should help fill the next entry; it should never recategorize previous time. Avoid blindly carrying Development into the next design session simply because the issue is unchanged.

### Ticket numbers overwhelm a generic tag picker

In January 2026, a Toggl user described using tags for client ticket identifiers. By July, overlapping names and numbers from other clients made searches increasingly noisy. [Firsthand report and follow-up](https://community.toggl.com/t/make-tags-client-or-project-specific/4042).

**Avoidance:** store an issue reference with an identity, title, URL, and source workspace. Search by issue identifier, title, or pasted URL. Rank the selected project's issues first and offer a deliberate “Search all accessible issues” escape hatch. Do not turn every Linear issue into a global tag.

### Users bend the taxonomy to fit what the UI shows

In a 2019 Toggl discussion, one person used tags for work types while another used projects as categories because the daily breakdown displayed them conveniently. A 2022 discussion similarly favored descriptions or separate projects over less-visible tags. [2019 discussion](https://www.reddit.com/r/Cortex/comments/bum0so), [2022 discussion](https://www.reddit.com/r/Cortex/comments/zobmpk).

**Avoidance:** make work type visible in the entry list and give it an obvious report. Merely adding a field does not establish a usable convention. These older accounts illustrate the mechanism, not current Toggl UI behavior; the accessible evidence here was search-indexed discussion text.

### Required classification can block recording altogether

Clockify documents that requiring a task when none is available can prevent starting a timer or saving an entry. This is a documented product edge case, rather than a sampled user complaint. [Clockify troubleshooting](https://clockify.me/help/troubleshooting/project-issues/cant-select-project-2).

**Avoidance:** allow unclassified time and linking later. Show missing work types in a review filter. A failed Linear lookup must not prevent recording time when Recount itself is available. This does not imply adding an offline client runtime.

## 4. A focused first version

Create a short workspace **Activities** catalog starting with Design, Development, and Project Management. Make these available in every project without setup. Project pages should show their activity breakdown. Inheritance and custom project activities are longer-term scope, not configuration required for v1.

Keep that catalog internally consistent: a design meeting can be Design, with “meeting” in its note or a future secondary label. Mixing discipline, communication medium, and focus level in one required choice makes classification ambiguous. Optional descriptive labels could eventually be many:many with entries, but should not replace the single work-type allocation used for additive reports.

On desktop, let users select captured intervals, inspect their context, adjust boundaries, and save classified entries. Keep manual entries and timers available. Add explainable suggestions from clear identifiers and explicit user rules before attempting broad AI inference. Preserve corrections on accepted entries; regenerating suggestions must not overwrite them. Begin with explicit acceptance rather than approval triggered merely by elapsed time.

In the time-entry editor, show Project, Activity, and an optional **Link Linear issue** control. Support both directions:

1. Choose the project, then search its relevant issues.
2. Paste or select an issue, then suggest the mapped Recount project.

An existing user-selected project wins unless the user explicitly changes it. If an issue suggests a different project, show the discrepancy and allow a deliberate override. Some Linear issues have no project, and cross-project coordination is real work. Keep these entries representable rather than forcing a misleading assignment.

Remember relevant selections per user. Include recent issues and assigned issues as shortcuts, but allow searching other accessible issues. Keep completed issues discoverable for retrospective logging and follow-up work.

Allow batch classification and linking after capture. For the first version, use one optional primary issue and one optional work type per entry. If a session genuinely spans issues, split its duration into entries; do not attach the full duration to several issues and inflate totals.

Include these reports and exports in the initial feature scope:

- Project by work type, including unclassified time.
- Work type across projects and over time.
- Issue total, with its work-type breakdown and underlying entries.
- Separate export columns for project, work type, issue identifier/title/URL, and duration.

Keep Linear statuses, priorities, assignments, estimates, and sub-issue management in Linear. Issue completion timestamps and app activity can suggest context; they are not measurements of time spent. Suggest an issue when the evidence supports it, and allow abstention when it does not. Defer unattended assignment until correction rates and review behavior justify it.

## 5. Linear integration rules that prevent expensive mistakes

### Preserve identity and historical allocation

Use Linear's API entity ID with the source organization and Recount workspace as identity; treat the human issue identifier and title as display metadata. Linear documents that moving an issue between teams changes its visible identifier and can change project membership. [Linear issue moves](https://linear.app/docs/editing-issues), [API examples using entity IDs](https://linear.app/developers/graphql).

Keep a minimal last-known identifier/title/URL alongside the durable reference. Refresh current metadata, but do not silently change an old entry's Recount project or work type when its Linear issue moves. Disconnecting and reconnecting the same organization should recover existing references rather than create duplicates tied to a new credential row.

Archive work types already used by entries instead of deleting their meaning. Clockify explicitly documents that deleting a task removes its association from existing entries; Recount can avoid that loss. For a category rename, keep its identity and totals; a change in meaning should create a new category. [Clockify task lifecycle](https://clockify.me/help/projects/working-with-tasks).

Linear also archives issues and allows deletion. Retain recorded duration and allocation if the source disappears, and show an unavailable source state. Cached issue titles must still obey access rules: preserving history is not permission to expose previously private issue metadata to everyone. [Linear archive/delete behavior](https://linear.app/docs/delete-archive-issues).

### Make project mapping explicit

Store an explicit relationship between a Recount project and a Linear project; do not match by name alone or assume a Linear team represents a client. Timely documents fallback mappings that can place projects under the wrong client. Use suggestions with visible correction rather than silent accounting decisions. [Timely mapping FAQ](https://www.timely.com/help/handbook/integrations/linear-sync/).

Use a 1:many mapping from the first version: a Recount project can aggregate several Linear projects, while each source project has at most one default Recount destination within that workspace. This revises the earlier recommendation to defer aggregation. Entry-level overrides remain explicit, and mapping changes affect future suggestions rather than rewriting history.

### Keep recording independent of synchronization

Begin with authorized search/lookups and a small metadata cache. Respect pagination: Linear's list queries return 50 results by default, with cursors for subsequent pages. An issue or project beyond the first page must not appear nonexistent. [Linear pagination](https://linear.app/developers/pagination).

For continuous refresh, Linear recommends webhooks instead of frequent polling. Use bounded requests and rate-limit recovery. [Linear rate-limit guidance](https://linear.app/developers/rate-limiting).

Webhook processing should verify signatures, deduplicate deliveries, and handle events arriving out of order. Linear supplies delivery identifiers but retries failed deliveries only a limited number of times; use targeted reconciliation after failures rather than assuming every change arrives. Webhooks require a publicly reachable HTTPS endpoint, so they belong on the server, not the desktop app. [Linear webhooks](https://linear.app/developers/webhooks).

Specify visibility before a shared rollout: a workspace integration's access does not automatically establish that every Recount member may browse every imported issue. Query and cached metadata access need an explicit membership policy.

### Add write-back only when it is useful

First release: link and report inside Recount. Later, optionally publish one maintained time-summary attachment per issue, pointing back to Recount. Timing uses a related approach. Linear's attachment API supports updating the attachment associated with the same issue and URL. This gives a concrete alternative to posting a new comment for every time entry. [Timing integration](https://linear.app/integrations/timing), [Linear attachments](https://linear.app/developers/attachments).

Define which users' time is included and which notes are shareable before enabling write-back. Entry edits and deletions must update the summary. Recount remains authoritative for durations.

## 6. What this means for the current Recount code

Source inspection found a useful starting point, but issue linking is new work:

- [Time storage](/Users/semstassen/projects/personal/recount/packages/db/src/schema/time-tracking.ts) currently stores member, optional project, and start/stop timestamps. It has no work-type or issue relationship.
- [Projects](/Users/semstassen/projects/personal/recount/packages/db/src/schema/project.ts) currently hold name, billing flag, and notes; the proposed catalog is additional functionality.
- [The Linear provider](/Users/semstassen/projects/personal/recount/packages/runtime-server/src/modules/integrations/providers/linear/linear-provider.ts) validates credentials and reads project IDs/names. Its project listing consumes a single connection's nodes without a pagination loop.
- [Integration storage](/Users/semstassen/projects/personal/recount/packages/db/src/schema/integrations.ts) contains connections and encrypted credentials. A project-mapping table is commented out, so it is not an implemented relationship.

A plausible implementation needs a workspace activity catalog, durable external issue references, 1:many project mappings, and optional classification/reference fields on persisted time records. Project-specific activity scope and inheritance are deferred. This report uses the user-facing term “time entry”; the repo instructions name the persisted concept TimeRecord, while the current glossary and source still include Time Entry terminology. This research does not settle that existing vocabulary mismatch or rename code.

Follow the existing [architecture guide](/Users/semstassen/projects/personal/recount/docs/module-and-runtime-architecture.md): domain classification behavior belongs in capability modules; Linear API calls, synchronization, and query services belong in runtime-server; browser-safe payloads belong in protocol. Preserve workspace-bound access checks. [ADR-0002](/Users/semstassen/projects/personal/recount/docs/adr/0002-command-side-repositories-and-runtime-owned-reads.md) and [ADR-0003](/Users/semstassen/projects/personal/recount/docs/adr/0003-defer-optimistic-runtime-preserve-command-seam.md) support this separation and defer an optimistic client runtime.

## 7. Validate before expanding

Test these scenarios with a small working prototype and representative users:

| Scenario | Success condition |
| --- | --- |
| Design and development on the same issue | One issue total, separate work-type totals |
| PM meeting with no issue | Valid entry and useful project report |
| Reviewing someone else's issue | Search can find it without assignment to the tracker |
| Linear unavailable while Recount works | Time can still be saved and linked later |
| Issue renamed, moved, archived, or inaccessible | Duration/allocation remain intact; display/access behavior is clear |
| Workspace activity archived | Existing history survives; new choices stay relevant |
| Disconnect and reconnect integration | No lost time or duplicate issue identities |
| Issue or project beyond the first API page | Search/mapping can still discover it |
| One Recount project with three Linear projects | All three suggest the same destination; issue-level detail survives |
| One issue with Design, Development, and PM sessions | Distinct work-type totals and one correct issue total |
| Generic editor/meeting activity with no issue identifier | Suggest project/work type if supported; leave issue unset |
| Raw activity deleted after entry acceptance | Accepted duration and classification survive |
| Suggested interval overlaps an existing manual entry | Review exposes the overlap instead of silently duplicating time |

Observe time needed to classify an entry, correction frequency, unclassified time, and whether users can answer “How much design work did we do?” without restructuring their data. These are proposed validation measures, not established benchmarks.

The largest unresolved product question is whether users also need independently managed local deliverables. The examples Design, Dev, and PM do not establish that need. The smallest coherent release is workspace work types plus optional Linear issue links, integrated into manual entry and captured-activity review, with reporting and historical integrity included from the beginning.

## Evidence limits

This research combines current official documentation with a small qualitative sample of firsthand accounts. It is strongest on concrete taxonomy, repetition, reporting, and integration failure cases. It is not a representative satisfaction survey, hands-on competitor usability test, or verification against the user's live Linear workspace. Product documentation establishes advertised behavior; recommendations and proposed safeguards are design inferences. Toggl Track-era feedback is identified separately from current Toggl 2.0 documentation. No application code was changed.
