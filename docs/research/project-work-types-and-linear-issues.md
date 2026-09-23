# Project work types and Linear issue links

Research date: 23 September 2026. Scope: product documentation, firsthand user feedback, Linear's API documentation, and Recount's current source. This is a product recommendation, not an implementation specification or an accepted architecture decision.

**Recommendation: add reusable work types such as Design, Development, and Project Management to projects, and let each time entry optionally link to a Linear issue. Keep these as separate dimensions.** Linear should own the issue's title, status, and lifecycle; Recount should own recorded time and its classification.

The distinction matters because the same issue can involve design, development, and coordination. A project meeting can also be legitimate work without a corresponding issue. Calling both of these concepts “tasks” makes those cases unnecessarily difficult.

## 1. The model I recommend

| Dimension | Question it answers | Example | Proposed behavior |
| --- | --- | --- | --- |
| Project | What body of work is this for? | Website redesign | Existing Recount project; optionally mapped to a Linear project |
| Work type | What kind of work did I do? | Design, Development, Project Management | Shared workspace catalog, enabled per project |
| Linked issue | Which specific work item did this advance? | WEB-142: Redesign checkout | Optional structured reference to a Linear issue |
| Note | What happened during this session? | Reviewed mobile checkout variants | Optional human explanation |

Use **Work type** in the interface initially. “Activity” is reasonable, but Recount already has an activity-history surface for observed computer use. “Work type” distinguishes deliberate classification from captured activity. Reserve “Issue” for Linear items; defer a separate local task manager until users demonstrate a need for one.

Illustrative entries:

| Project          | Work type          | Linked issue           | Time       |
| ---------------- | ------------------ | ---------------------- | ---------- |
| Website redesign | Design             | WEB-142                | 45 minutes |
| Website redesign | Development        | WEB-142                | 90 minutes |
| Website redesign | Project Management | None — weekly planning | 30 minutes |

This produces 165 minutes for the project, 135 minutes for WEB-142, and separate totals for each work type. Each entry contributes its duration once to each relevant report. Work type belongs on the entry: making it a permanent property of the issue would prevent this breakdown.

## 2. What similar apps teach us

| App | Documented approach | Lesson for Recount |
| --- | --- | --- |
| Harvest | Account-wide tasks can be added to projects, with defaults and project-specific configuration. Its API examples include Graphic Design and Business Development. | Reusable service categories are an established pattern. A project's available categories do not need to be independent copies. |
| Clockify | Tasks categorize activity inside a project; descriptions can identify specific work. Tasks can also be completed as to-dos. | One name is serving two lifecycles: an ongoing category and a completable deliverable. Separate them. |
| Toggl 2.0 | Time logs can carry project, task, and tag independently; its vocabulary distinguishes tasks from time logs. | Separate classification dimensions are viable. Be careful comparing current 2.0 behavior with older Track feedback. |
| Timely | Its Linear sync lets users search and attach existing issues as references without importing them as Timely Tasks. Sync is currently one-way into Timely. | Linking time to externally managed work does not require building a duplicate task manager. |
| Timing | Its Mac integration suggests Linear issue titles when creating time entries and can publish time summaries as issue attachments. Imports are limited to assigned issues. | A desktop time-review workflow is a close precedent; an assigned-only list would miss review and collaboration work. |

Sources: [Harvest project tasks](https://support.getharvest.com/hc/en-us/articles/360048686831-Create-and-duplicate-projects), [Harvest task API](https://help.getharvest.com/api-v2/tasks-api/tasks/tasks/), [Clockify tasks](https://clockify.me/help/projects/working-with-tasks), [Toggl vocabulary](https://docs.toggl.com/toggl-2.0-vocabulary), [Timely Linear sync](https://www.timely.com/help/handbook/integrations/linear-sync/), [Timing Linear integration](https://timingapp.com/help/linear).

Harvest also demonstrates why “integration” needs a precise definition. Its Linear extension prepopulates an issue reference and remembers the selected Harvest project/task, but does not synchronize the project/task catalogs and does not work inside Linear's desktop app. Recount should offer issue linking in its own entry editor, independently of browser extension buttons. [Harvest's Linear integration FAQ](https://support.getharvest.com/hc/en-us/articles/28496481447565-Linear-Track-time-from-Linear-issues).

## 3. What people actually complain about

These are concrete failure cases, not evidence of how frequently users encounter them. Dates identify the reported experience; historical complaints do not establish that the same limitation still exists today.

### Duplicate categories just to get the right report

A Toggl user tracked the internal customer as project and work type as tag. In December 2024, they could not produce the desired day-by-tag pivot. Their workaround required identically named tasks in every project. [Firsthand report and support reply](https://community.toggl.com/t/pivot-table-of-date-x-tag/529).

**Avoidance:** one workspace identity for “Design,” with project enablement. Ship cross-project work-type reporting with the feature. Do not leave users to discover after weeks of tracking that they chose a field the reporting system cannot group by.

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

On a project's page, provide a **Work types** section with Design, Development, and Project Management available from a workspace catalog. Let users enable or disable types per project and add another when needed. Start with a short list; custom taxonomies should be earned by reporting needs.

In the time-entry editor, show Project, Work type, and an optional **Link Linear issue** control. Support both directions:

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

Keep Linear statuses, priorities, assignments, estimates, and sub-issue management in Linear. Issue completion timestamps and app activity can suggest context; they are not measurements of time spent. Defer automatic issue assignment until suggestions can be reviewed and corrected reliably.

## 5. Linear integration rules that prevent expensive mistakes

### Preserve identity and historical allocation

Use Linear's API entity ID with the source organization and Recount workspace as identity; treat the human issue identifier and title as display metadata. Linear documents that moving an issue between teams changes its visible identifier and can change project membership. [Linear issue moves](https://linear.app/docs/editing-issues), [API examples using entity IDs](https://linear.app/developers/graphql).

Keep a minimal last-known identifier/title/URL alongside the durable reference. Refresh current metadata, but do not silently change an old entry's Recount project or work type when its Linear issue moves. Disconnecting and reconnecting the same organization should recover existing references rather than create duplicates tied to a new credential row.

Archive work types already used by entries instead of deleting their meaning. Clockify explicitly documents that deleting a task removes its association from existing entries; Recount can avoid that loss. For a category rename, keep its identity and totals; a change in meaning should create a new category. [Clockify task lifecycle](https://clockify.me/help/projects/working-with-tasks).

Linear also archives issues and allows deletion. Retain recorded duration and allocation if the source disappears, and show an unavailable source state. Cached issue titles must still obey access rules: preserving history is not permission to expose previously private issue metadata to everyone. [Linear archive/delete behavior](https://linear.app/docs/delete-archive-issues).

### Make project mapping explicit

Store an explicit relationship between a Recount project and a Linear project; do not match by name alone or assume a Linear team represents a client. Timely documents fallback mappings that can place projects under the wrong client. Use suggestions with visible correction rather than silent accounting decisions. [Timely mapping FAQ](https://www.timely.com/help/handbook/integrations/linear-sync/).

Start with a simple mapping UI. If several Linear projects need to roll into one Recount project, allow that deliberately later; avoid ambiguous automatic allocation of one source project to several destinations.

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

A plausible implementation needs a workspace work-type catalog, project enablement relationships, durable external issue references, project mappings, and optional classification/reference fields on persisted time records. Keep the feature vocabulary aligned with the repository's TimeTracking/TimeRecord convention, even though some current source files still use TimeEntry names.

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
| Work type disabled on a project | Existing history survives; new choices stay relevant |
| Disconnect and reconnect integration | No lost time or duplicate issue identities |
| Issue or project beyond the first API page | Search/mapping can still discover it |

Observe time needed to classify an entry, correction frequency, unclassified time, and whether users can answer “How much design work did we do?” without restructuring their data. These are proposed validation measures, not established benchmarks.

The largest unresolved product question is whether users also need independently managed local deliverables. The examples Design, Dev, and PM do not establish that need. The smallest coherent release is reusable work types plus optional Linear issue links, with reporting and historical integrity included from the beginning.

## Evidence limits

This research combines current official documentation with a small qualitative sample of firsthand accounts. It is strongest on concrete taxonomy, repetition, reporting, and integration failure cases. It is not a representative satisfaction survey, hands-on competitor usability test, or verification against the user's live Linear workspace. Product documentation establishes advertised behavior; recommendations and proposed safeguards are design inferences. Toggl Track-era feedback is identified separately from current Toggl 2.0 documentation. No application code was changed.
