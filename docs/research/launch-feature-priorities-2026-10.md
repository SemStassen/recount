# Recount: features to build before launch

Research date: 16 October 2026. Status: recommendation for product decisions, not an approved implementation specification. Audience confirmed by the founder: freelancers, consultants, small agencies, and service teams. [Competitor evidence](competitor-landscape-2026-10.md) records current first-party sources and pricing qualifications.

## Recommendation

Launch a focused product for **turning a fragmented workday into a reviewed, usable client timesheet, with private evidence kept on the person's Mac**. The product should serve an individual first and let small teams deliberately share confirmed time for billing. Do not make resource planning, invoicing, or a large integration catalog prerequisites.

Automatic capture, private timelines, AI classification, and client/project reports already exist. Clockify even documents local private activity capture, conversion to entries, and offline capture; Toggl offers private Timeline history with optional cloud sync. These are useful requirements, not unique positioning. [Clockify Auto Tracker](https://clockify.me/features/auto-tracker), [Toggl Timeline](https://support.toggl.com/en-us/article/the-timeline-feature-1txzwm1/).

The strongest testable differentiator is **less effort to produce time people trust**. Treat that as a hypothesis to measure, not a claim of superiority. Rize, Timely, Timing, and Memtime are direct workflow competitors; Dayflow makes a private AI timeline alone a weak paid proposition. See the linked competitor evidence for those comparisons.

The numbered list below is the proposed build order within the indicated dependencies. Safety and installability gate external testing; usable output and team handoff gate the advertised public product. None of the suggested numerical targets are established market benchmarks.

## What Recount already has

Source inspection, not hands-on acceptance testing; the working tree contains other in-progress changes. Findings describe this checkout on the research date.

| Capability | Observed implementation and limitation |
| --- | --- |
| Basic tracking | Start/stop timer; manual creation, update, and deletion of Completed Time Entries; day/week calendar; Project and Activity classification. [Commands](../../packages/domain/src/time-tracking/commands.ts), [calendar](../../packages/app-ui/src/features/time-tracking/time-tracking-page.tsx). |
| Client setup | Clients, Projects, project-level billability, Activities, Workspaces and invitations exist. A Time Entry currently has no description or billability override. [Project](../../packages/domain/src/project/project.ts), [entry fields](../../packages/domain/src/time-tracking/time-entry/shared.ts). |
| Integrations | Linear credentials and project import exist. This does not establish time export, issue-level tracking, calendar import, or two-way sync. [Provider](../../packages/runtime-server/src/capabilities/integrations/providers/linear/linear-provider.ts). |
| Local evidence | Optional Screen Capture, tray controls, login setting, retry/status and local history summary. History currently becomes unavailable when capture stops. No user-facing exclusion, retention or deletion controls were found in the inspected recorder settings and launch arguments. [Settings](../../packages/app-ui/src/routes/_authenticated/_workspace/$workspaceSlug/settings/recorder/-components/capture-controls.tsx), [session](../../apps/desktop/src/recorder/screenpipe/session.ts), [desktop guide](../../apps/desktop/README.md). |
| Work Suggestions | Explicit generation, on-device Apple model, suggested intervals with evidence in the contract, and individual approval through the entry form. Suggestions are transient and cleared on scope/navigation changes; no persistent review ledger exists. The inspected panel does not render the supporting evidence. Successful creation currently logs to the console rather than resolving/removing the suggestion. [State](../../packages/app-ui/src/features/time-tracking/work-suggestions/work-suggestions-state.ts), [panel](../../packages/app-ui/src/features/time-tracking/time-entry-editor/time-entry-panel.tsx), [creation form](../../packages/app-ui/src/features/time-tracking/time-entry-editor/use-time-entry-editor.ts). |
| Sharing and output | Current glossary keeps work private to its owning Workspace Member. The inspected route/command inventory does not expose reports, CSV export, team timesheet submission, or paid subscription management. This is a scoped inspection, not proof that no supporting code exists anywhere. [Glossary](../../CONTEXT.md), [queries](../../packages/runtime-server/src/capabilities/time-tracking/time-tracking-queries.ts). |
| Distribution | Local arm64/macOS 26 package exists with ad-hoc signing; notarization and coordinated updates remain release work. Device qualification and model accuracy are unproven. [Desktop guide](../../apps/desktop/README.md). |

## Concrete launch backlog

### 1. Give people real control over captured data

**Build:** exclude selected apps and sensitive windows/sites at collection time; immediate tray pause; visible capture status; a finite configurable retention window; delete a selected interval or all local Recorded Activity; show disk usage. Keep capture off until explicit consent. Clearly explain that closing the Dashboard leaves the recorder running and that local history belongs to the OS user, independently of the signed-in Recount User.

**Done when:** an excluded test app/site leaves no recoverable screenshot, OCR, or derived evidence; deletion clears underlying captured media, text and derived local review data; paused capture produces no new samples; retention enforcement works while the UI is closed. If reliable site exclusion cannot be guaranteed, exclude the whole browser and state that limitation. Choose the default retention with pilot users rather than pretending one duration fits all.

**Why now:** consultants handle other people's confidential material. Local storage alone is insufficient control. Timing documents private-mode, exclusions and activity deletion; see competitor evidence. An existing on/off toggle is a foundation, not completion of this item.

### 2. Close the local security and distribution gaps

**Build:** authenticate sensitive local history/frame endpoints, audit remaining exemptions, constrain local data-file access and prevent captured content/secrets from entering diagnostics. Ship a Developer ID signed and notarized installer with supported-device requirements, a verified update/replacement path, and clear uninstall/data-removal choices.

**Done when:** unauthenticated frame/history reads fail in the packaged application; a fresh supported Mac can install, grant consent, capture, restart, update and quit all processes successfully. Test recorder survival after closing the Dashboard and collector shutdown after recorder failure. Verify permission behavior after updating the installed app. Publish macOS/Apple Silicon/Apple Intelligence requirements accurately.

**Evidence:** the desktop guide explicitly documents unauthenticated frame routes and outstanding distribution work. These are documented findings requiring re-verification, not a fresh security audit. Independently harden Recount's MIT-bounded fork; import no newer official Screenpipe code. [Desktop security and packaging](../../apps/desktop/README.md), [license boundary](../../AGENTS.md).

**Gate:** items 1–2 precede pilots collecting real client evidence. They can progress alongside the workflow work below.

### 3. Make Work Suggestion review complete and repeatable

**Build:** show supporting app/window/time evidence, uncertain boundaries and unknown classifications; edit, accept, dismiss and undo; keyboard navigation; approve a selected group after review. Successfully accepted suggestions must leave the pending queue, with explicit saved/failed feedback. Preserve review decisions locally across navigation/restart, isolated by User/Workspace context. Discard or revalidate them after evidence deletion or catalog changes.

**Done when:** repeated clicks, generation, navigation and restart do not silently produce duplicate Time Entries or resurrect dismissed suggestions. Existing entries are visible alongside suggestions; overlapping periods are flagged for a decision rather than automatically counted or deleted. Unknown work remains unassigned until reviewed. A failed save keeps the edited proposal recoverable and visibly unsaved.

**Boundary:** persist local review state, not a new offline command executor. Approval still uses the authoritative server. Review persistence changes the current ephemeral design and needs a concrete implementation decision; this research does not approve a new architecture.

**Why now:** this is the central paid workflow. The current generator is an experiment, not a completed review loop. Rize and Timely already compete on reviewed automatic entries; see competitor evidence.

### 4. Let users reconstruct a day without enabling capture

**Build:** a selected-day evidence timeline usable while capture is paused; clear idle/unobserved gaps; quick manual additions for calls, meetings and off-computer work. Add fast split, merge, reassignment and boundary editing with undo. Keyboard/form controls must work; drag creation/resizing is optional polish if those paths are already fast.

**Done when:** a user can pause capture, reconstruct yesterday, correct a mixed-project block and add an unobserved meeting without enabling collection again. Never equate screen presence, a meeting booking or an observation gap with worked time. Unsupported model devices retain a useful manual workflow; do not imply equivalent AI support.

**Dependency:** paused-history access requires independent changes in the local fork; it is currently deferred. [History evidence](screenpipe-pause-and-history.md). This item is broader than fixing that limitation alone.

### 5. Add the fields that make time useful for clients

**Build:** an optional per-entry work description and billable/non-billable choice, defaulted from Project. Offer recent Projects/Activities and batch classification. Preserve actual elapsed work separately from any later billing adjustments.

**Done when:** a consultant can describe a deliverable and mark a non-billable conversation inside a normally billable Project; editing the Project default cannot silently rewrite past billing decisions. Entries can remain unclassified during capture/reconstruction, with unresolved fields visible before export.

**Why now:** client/project labels alone often cannot explain a bill. Harvest's report separates billable and non-billable time; its entry API includes notes and billability. This motivates the proposal but does not validate every target customer's required fields. [Time report](https://support.getharvest.com/hc/en-us/articles/360048181692-Time-report), [Time Entries API](https://help.getharvest.com/api-v2/timesheets-api/timesheets/time-entries/).

### 6. Produce a trustworthy report and portable export

**Build:** date-range reports grouped by Client, Project and Activity, with daily/weekly totals, billable breakdown and drill-down. Export detailed and summary CSV; include stable entry IDs, descriptions, classification, explicit timestamps/time zone, and unrounded duration. Exclude raw Recorded Activity and evidence. Keep raw export available if a paid plan expires.

**Done when:** displayed and exported totals reconcile; cross-midnight/DST intervals use documented range/time-zone rules; running timers and overlapping entries are represented explicitly rather than silently inflating a workday. A freelancer can use the output to prepare an invoice in their existing system.

**Why now:** output completes the job. Harvest and Clockify already support report/export workflows. CSV is the first delivery mechanism; branded PDF, rates, tax, invoice sending and payments can wait. [Harvest exports](https://support.getharvest.com/hc/en-us/articles/31625325401229-Exporting-data), [Clockify reports](https://clockify.me/features/reports).

### 7. Give small teams an explicit confirmed-time handoff

**Build:** contributor-owned draft → submit selected week/time → reviewer returns with reason or accepts; a small team's submitted/missing/returned view; reports/CSV over deliberately submitted entries. Define what happens to an edited accepted entry and retain change attribution. Submission shares approved Time Entry fields only, never screenshots, captured text or private draft suggestions.

**Done when:** a team member can see exactly what the invoice preparer can access; reviewers cannot discover another person's private drafts or Recorded Activity; no one can silently change somebody else's time. Inviting someone or assigning an Admin role must not silently grant broader time visibility. Accepted-time changes must be visible and require the defined re-review behavior.

**Product decision required before implementation:** current minimum-product rules prohibit discovery of others' work. Specify the sharing authority, recipient role and submission semantics before changing queries or permissions. Do not assume existing Workspace Roles resolve that question. [Current ownership](../../CONTEXT.md).

**Launch condition:** include this for a public small-team claim. If it is deferred, launch explicitly for individuals and keep teams in a pilot using contributor-provided CSV. Rize/Timely already offer team workflows; a Workspace invitation alone is insufficient. See competitor evidence.

### 8. Deliver an unassisted first successful day

**Build:** a short setup path covering supported hardware/model availability, privacy choices, capture permission, one Project/Activity and a sample review. Show first real capture, useful progress/error states, save success/failure, and a visible route to support. Explain local evidence versus server-stored confirmed time and shared submitted time. Provide an optional user-scheduled review reminder.

**Done when:** a new user reaches a correctly saved entry and export without founder assistance. Permission denied, model unavailable, empty history, offline backend, and expired Session each show a next action. Capture can continue locally during a backend outage, but approval must honestly remain unsaved; full offline Time Entry writes are deferred under [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md).

### 9. Make a paid launch operationally complete

**Build for a paid launch:** published pricing and trial terms, working entitlement/purchase flow, cancellation and billing support, data export/deletion path, and a clear privacy/data-flow statement. A hosted checkout and manual-assisted pilot billing are enough initially; do not build custom financial infrastructure. A free beta can defer automated billing, not truthful terms or data controls.

**Done when:** a customer can understand what they pay for, leave without losing access to an export, and request help/deletion. Verify confirmed-time backup/restore operationally before asking customers to depend on it. These are product/operational gates, not a legal compliance assessment.

## Sequence and cut line

1. **Before real-data pilots:** complete controls/security in 1–2 and baseline save feedback in 3; qualify the actual packaged application.
2. **Before public individual launch:** finish 3–6 and 8, prove the review improvement below, and complete 9 if charging.
3. **Before advertising team readiness:** finish 7 with actual small-team invoice-preparation pilots. Keep private evidence private throughout.

Do not convert this into nine independent greenfield projects. Extend the existing forms, capture controls, commands and Project/Client model. There is no justified calendar estimate from this desk research; native history/privacy work and team visibility are the largest unresolved scope risks.

## What should wait

| Feature | Why it should not block launch | Reconsider when |
| --- | --- | --- |
| Native invoices, payments, expenses, payroll | CSV can finish the initial handoff without becoming an accounting product. | Pilots repeatedly cannot use the output in their existing billing flow. |
| Resource planning, capacity, profitability forecasting | Different buyer/workflow; existing discovery is promising but not validated. | Confirmed time is adopted and buyers demonstrate a recurring planning decision. |
| Google/Outlook calendar integration | Helpful for meetings, but manual off-computer entry can cover the first release. | Repeated pilot correction burden is dominated by meetings; import as evidence, not proof of work. |
| Two-way Harvest/Clockify/Toggl export, broad integrations | Valuable for teams keeping an existing system, but choose one destination from actual pilots. | CSV handoff repeatedly fails or duplication blocks paid adoption. Promote one integration to a launch blocker for that segment if demonstrated. |
| More model backends, training from corrections, automatic background approval | Review quality matters more than model variety. Automatic approval weakens the proposed trust contract. | Measured failures cannot be solved with segmentation, context or explicit review. |
| Windows/Linux/mobile capture, Intel support | Expands native qualification and privacy surface before the workflow is proven. | Supported-platform demand is the recurring reason qualified customers decline. |
| Full offline command queues/reconciliation | Explicitly deferred architecture and significant correctness work. | Field evidence triggers ADR-0003's re-entry decisions. |
| Surveillance/productivity scores | Undermines contributor trust and serves a different buying motivation. | No current recommendation to pursue. |

## Evidence to earn before launch

Run a proposed 8–12-person pilot across solo consultants and at least two small service teams for two working weeks. Include an automatic-tracker user, a manual-tracker user, a capture-averse person, fragmented/meeting-heavy days, and more than one supported Mac configuration. These numbers are a practical discovery proposal, not statistical validation.

Measure the same users against their current method: elapsed review time including generation wait, hands-on correction time, wrong Project/Activity assignments, missed work, duplicate/overlapping intervals, rejected suggestions, export reconciliation, and whether the invoice preparer actually uses the result. Do not call observation coverage or model self-confidence accuracy.

Provisional go/no-go targets to agree before running the pilot:

- Median hands-on day review at most three minutes and at least 50% below that user's observed baseline. Record full elapsed waiting time separately; the existing one-day feasibility run is not a product benchmark.
- Every accepted Time Entry is saved once or remains visibly unsaved; zero silent loss, unintended sharing, privacy-exclusion failures or unexplained report/export differences in the exercised cases. A small pilot cannot prove absence of all such defects.
- Users correctly explain what remains local, what is sent to the server and what a reviewer can see.
- Both team invoice preparers complete their real weekly handoff without founder-side data repair; several participants agree to a paid continuation at an explicit price. Record counts and reasons, not a manufactured conversion-rate claim.

If review takes as long as the current method, improve or narrow the workflow before adding planning. If capture is refused, validate a manual/evidence-light path before broadening collection. If team export is the repeated blocker, prioritize one real destination over more AI features.

## Limits

Competitor capabilities are first-party documented claims, not independently tested quality. Pricing and features can change. Existing September discovery contains qualitative customer evidence but does not establish market size or willingness to pay. This recommendation combines that context, current official competitor material and scoped source inspection; it is not a completed usability study, security audit, licensing review or launch certification. No code changes or commits are authorized by this research.
