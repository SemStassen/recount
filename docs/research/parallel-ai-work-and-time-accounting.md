# An opinionated time tracker for parallel human and AI work

24 September 2026. Product analysis and proposed direction for Recount. This revisits the earlier single-activity discussion; it does not authorize implementation or replace accepted domain rules. Sources describe supported behavior, not comparative effectiveness. Worked examples are illustrative.

## Recommendation

**Recount should explain where your involvement went, what you delegated, and what came back.** Its central view should put a person's time alongside concurrent AI work, linked by projects and issues. These histories are related, but their durations must remain separate.

Retain an optional, single **Activity** on each human time allocation. Allow many concurrent **Agent Runs**. Treat labels as optional, overlapping descriptions, not a solution to concurrency. A useful daily summary is “60 minutes of your time; 2 agent runs; 2 results reviewed,” with reported agent durations available separately. “125 minutes worked” would combine unlike quantities and be misleading.

The substantive revision to the previous advice is that **splitting human entries is not the solution to all parallel work**. It helps when a person switches between tasks. It does not represent an agent continuing on task A while the person works on B. That requires a separate record of delegated execution.

The strongest differentiation is not automatically filling more tags. It is making the relationship between human involvement, delegated work, and results understandable with little cleanup.

## 1. Four different situations were being conflated

| Situation | Example | Proposed representation |
| --- | --- | --- |
| Switching human involvement | Prompt an agent, design another screen, return to review its output | Human intervals associated with the appropriate work; group them for readable review |
| Concurrent execution | Two agents work while you design | Two Agent Runs alongside the human history |
| Concurrent human contexts | Listen to a project call while editing code | Preserve both contexts; choose a primary time allocation rather than count the full interval twice in personal totals |
| Several descriptions of one effort | A design review is a meeting, client work, and AI-assisted | One Activity plus optional descriptive context; those descriptions are not additional durations |

Multiple activities or labels alone cannot distinguish these situations. Labeling an hour “Development + Design + Research” says nothing about which actor did what, when execution overlapped, or how much human involvement each task required.

This is an accounting convention, not a claim that humans can never listen and type simultaneously. A person's elapsed hour remains one hour even when it has several useful descriptions. Conversely, two people working for an hour legitimately contribute two person-hours, and two independent agents can produce two run-hours.

## 2. What current evidence changes

| Evidence | What it supports, and what it does not |
| --- | --- |
| Rize separates labels from task/project/client structure, and offers editable suggestions. | A work-kind classification can coexist with issue references. This does not establish that foreground capture measures background agent execution. [Walkthrough](https://rize.io/guides/rize-walkthrough) |
| A Rize user reports poor Zoom/Codex metadata causing inaccurate suggestions; another asks to supply current-task intent. | More inference is not a substitute for explicit context and correction. These are individual reports, not prevalence estimates. [Metadata feedback](https://feedback.rize.io/p/incomplete-metadata), [intent feedback](https://feedback.rize.io/p/quick-capture-tasks-i-am-working-on-during-a-particular) |
| Anthropic describes an orchestrator delegating research to parallel agents. | Concurrent execution is real and relevant to product design. The article does not establish human time saved for an arbitrary user. [Engineering account](https://www.anthropic.com/engineering/multi-agent-research-system) |
| Claude Code telemetry distinguishes user/CLI active-time metrics, wall-clock interaction duration, and nested tool spans; tool spans can include permission waiting. | Durations have different meanings even within one source. Use source-defined metrics and separate waiting; do not add every parent and child span. These metrics still do not measure a person's complete workday. [Monitoring documentation](https://code.claude.com/docs/en/monitoring-usage) |
| Linear exposes agent sessions and activity-driven states. | Issues can connect human work and delegated work. A conversational “working” state is not proof of continuous execution. [Agent interaction](https://linear.app/developers/agent-interaction) |
| Timing supports overlapping time entries and documents counting overlap twice. | Overlap is a deliberate product choice in existing trackers, not inherently corrupt data. Recount must choose and label its own aggregation policy. [Timing time entries](https://timingapp.com/help/time-entries) |

None of these sources proves that screen history can reconstruct exact cognitive attention, autonomous runtime, or the counterfactual time a person would have needed without AI. Recount should not present such estimates as measurements.

## 3. A concrete hour

Suppose two independent agents report continuous running intervals, with no reported waits, and you review both results during this hour:

| Time | Your involvement | Agent A: implement checkout | Agent B: research accessibility |
| --- | --- | --- | --- |
| 09:00–09:05 | Brief A — Development | Not started | Not started |
| 09:05–09:10 | Brief B — Research | Running | Not started |
| 09:10–09:30 | Design another screen — Design | Running | Running |
| 09:30–09:40 | Review A — Development | Result available | Running |
| 09:40–09:50 | Continue screen design — Design | Result reviewed | Running |
| 09:50–10:00 | Review B — Research | Result reviewed | Result available, then reviewed |

The correct views answer different questions:

- **Your time:** 60 minutes. Development 15, Research 15, Design 30.
- **Agent run time:** A 25 minutes; B 40 minutes; 65 run-minutes in aggregate. That is source-reported running duration, not CPU time or equivalent human effort.
- **Clock time with an agent running:** 45 minutes, from 09:05 to 09:50. Two agents overlap for 20 minutes.
- **Results:** two outputs reviewed. Source execution finished and human acceptance are separate events; review does not automatically mean an issue is complete.

The checkout issue can show 15 minutes of your involvement alongside 25 reported agent minutes. Its briefing-to-end-of-review span is 40 minutes. None of those values replaces the others.

This example requires neither two simultaneous human timers nor assigning three activities to a single human entry. The parallelism lives in the agent history. At the same time, the UI should not force six separate editing chores: it can group entries by work item and let you review them together.

Grouping preserves gaps: the two Design intervals total 30 minutes, even though their first start and last stop span 40 minutes. Do not turn a grouped display row into a continuous 40-minute allocation.

## 4. Opinionated rules for the product

### Rule A: the default headline is “Your time”

Use the union of accepted human intervals for personal elapsed-work totals. Never silently add overlapping intervals for the same person. When project/activity allocations conflict, reserve the intersecting duration in a visible **Needs allocation** bucket until resolved. Include that bucket so the breakdown still reconciles to the total.

For example, two accepted entries cover 10:00–11:00, one Design/project A and one PM/project B. Show 60 minutes of Your time, with 60 minutes needing allocation. Offer “Use Design,” “Use PM,” or adjust boundaries. Do not show 120 minutes, and do not invent an unexplained 50/50 split. Duplicate contexts with the same allocation can be deduplicated for totals while retaining their source records.

Resolve conflicts per dimension: if both entries agree on project A but disagree on Activity, project A still gets its known 60 minutes while the Activity breakdown shows Needs allocation. A joint project-by-Activity report exposes the unresolved Activity within project A. Clip intervals to the reporting window before computing totals.

An unresolved entry is still recorded work. Missing Activity or Project goes into Unclassified/Unassigned rather than blocking capture. A draft suggestion is different: it does not enter accepted totals until accepted. Conflict-free portions can appear in reports while overlapping portions remain explicitly unresolved.

This changes the earlier proposed sum-of-entry-duration headline. It need not prohibit storing overlapping entries. If implementation follows, it requires an explicit reporting decision and migration of report semantics; existing history should not be destructively rewritten.

### Rule B: overlapping contexts are valid; duplicate human allocation is not the default

A 45-minute call containing 15 minutes of code editing should retain the call as context across the whole interval. Suggest PM for 30 minutes and Development for the 15 minutes of editing only when the evidence and the user's intent support that distinction. If the meeting itself was a design discussion, Design may be the right Activity throughout.

If both truly occurred continuously, propose a primary Activity and keep the secondary context visible. Let the owner choose the accounting interpretation. Avoid pretending to know percentages of attention. Fine-grained weighted allocations can be a later explicit feature if users demonstrate a real need; generic multi-select labels do not provide weights.

Do not force a two-second browser switch to create a new entry. Group coherent work into reviewable blocks, preserve underlying transitions, and allow split/merge. A 30-second glance at an agent can remain within a larger block unless it represents a meaningful intervention. This is a pragmatic reporting resolution, not exact attention measurement.

### Rule C: launching an agent does not start a second human clock

Briefing, supervising, correcting, reviewing, and integrating are human involvement. Classify them by the work they advance: prompting a coding agent is usually Development; reviewing design variants is usually Design. “AI” is a method, not a mandatory Activity competing with Design and Development.

The human timer must not continue simply because a linked agent remains running. Equally, an AI chat in the foreground is not sufficient to classify the user as idle. Quiet reading, thinking, and waiting while actively supervising can be real involvement. Explicit edits and intent must remain available when capture cannot distinguish them.

If the person leaves while the agent runs, record the agent's continuation without filling that absence with human time. Active supervision and unattended waiting should not be inferred solely from keyboard activity.

### Rule D: measure agent execution only as far as the source supports

An **Agent Run** is one source-identified execution attempt or unit of work, not an indefinitely open chat thread. Keep the provider's session/turn/attempt identity and state semantics. Allow many runs concurrently; relate retries and subagents without flattening them into extra human time.

Prefer source events and telemetry over window visibility. Preserve three levels of evidence:

| Source provides | Recount can show | Recount must not invent |
| --- | --- | --- |
| Reliable execution intervals and waits | Reported running/waiting durations, with source attribution | CPU utilization, human-equivalent hours, guaranteed productivity |
| Start/finish events or conversational session states | Run elapsed time and last reported state | Continuous active execution between sparse events |
| Only a window title, prompt, or user hint | A possible association or manually marked delegation | A measured background runtime |

Missing finish events become **Unknown / last seen**, not endless “Running.” Deduplicate events by source identity, handle late events, and display incomplete coverage. A source outage is not evidence the task finished. If the connector cannot distinguish execution from waiting, label the value **Run elapsed**, not active runtime.

Nested traces require special care. Do not sum an orchestration span plus the tool/subagent spans it encloses as independent runtime. Only aggregate intervals whose resource identities and inclusion rules are known; otherwise show per-run elapsed values without an overall agent-runtime total. This is why the illustrative 65-minute total assumes two independent runs with comparable measurements.

### Rule E: count results and review separately from execution

Keep “Agent finished,” “Result reviewed,” and the issue's actual status distinct. An agent can finish unsuccessfully, generate unusable work, or produce something that awaits a decision. Link artifacts or source results and allow a lightweight Reviewed/Needs changes action. Do not automatically complete the Linear issue because a run ended.

A useful issue detail is “Your time: 15m · 2 runs · latest result needs review.” A speculative “saved 3 hours” score is not. Longer runtime, more tokens, more commits, or more parallel agents does not establish more value. If reporting source costs later, keep them separate from duration and never count an inclusive parent cost plus its included children.

## 5. Activities versus labels: the actual decision

**Choose Activity for the primary work classification, single-select and optional.** Workspace-wide remains the v1 scope. Keep the proposed future inheritance and project-local additions as a scoping decision independent of concurrency.

Use concrete Activities such as Design, Development, Research, and PM. Do not overload this catalog with Meeting, AI-assisted, Urgent, and Agent running. Those describe format, method, priority, and execution state. Mixing axes creates the appearance that multiple Activity selection is necessary.

**Permit multiple descriptive labels only as secondary context when they earn their place.** They can support overlapping filters; their subtotals are explicitly non-additive. Prefer deriving facts such as “has linked agent runs” from actual relationships rather than creating manually maintained “AI” tags.

If the product insists on having just one visible classification control, choose Activity for now. A generic label platform with arbitrary groups, colors, scope, and multiplicity is not needed to make Recount appropriate for AI work. The essential additional model is Agent Runs, not more tags.

Multiple associated issues are also different from multiple time allocations. Keep one primary issue for allocation in v1; allow additional contextual links later without giving every linked issue the full duration. For cross-issue planning, assign the project with no primary issue instead of fabricating a precise issue breakdown.

## 6. Relationship cardinalities

These are proposed product relationships. Zero means absence is valid; there is no requirement to create a fake task, project, or user just to complete the hierarchy.

| Relationship | Recommended cardinality | Interpretation |
| --- | --- | --- |
| Workspace → Activity | 1:0..many; Activity belongs to exactly 1 Workspace | Shared catalog in v1 |
| Workspace Member → human Time Entry | 1:0..many; entry belongs to exactly 1 member | Ownership remains human; an agent is not a fake member |
| Project → human Time Entry | 1:0..many; entry has 0..1 Project | Independent allocation |
| Activity → human Time Entry | 1:0..many; entry has 0..1 Activity | Single primary classification |
| Linear issue → human Time Entry | 1:0..many; entry has 0..1 primary issue | Optional issue allocation |
| Workspace → Agent Run | 1:0..many; imported run belongs to exactly 1 Workspace | Source data remains workspace-scoped |
| Human initiator → Agent Run | 1:0..many; run has 0..1 known initiating member | Attribution of delegation does not assign the agent's duration to that human; scheduled runs may have no known initiator |
| Source execution identity ↔ imported Agent Run | 1:0..1 per Recount Workspace | Idempotent import; one run is not duplicated per person who reviews it |
| Agent Run → execution intervals | 1:0..many; each interval belongs to 1 Run | Several intervals can be separated by waits; zero if reliable timing is unavailable |
| Parent Agent Run → child Agent Run | 1:0..many; child has 0..1 parent when reported | Preserve nesting to avoid inclusive double counting |
| Project / issue → Agent Run | Each 1:0..many; run has 0..1 primary Project and 0..1 primary issue | A primary association, not proof all run duration is attributable there |
| Human Time Entry ↔ Agent Run | many:many through optional involvement links | One session can supervise several runs; one run can receive briefing/review from several human entries |
| Human Time Entry ↔ secondary Label | Optional many:many, deferred | Descriptions for filtering, not time allocation |
| Project ↔ Activity | many:many through human entries | No project-activity configuration in v1 |

For an agent execution covering several unrelated issues, retain it at project level or use distinct child executions when the source supplies them. Do not clone a measured run for every issue. General multi-issue duration allocation is later scope, with explicit weights or intervals if required.

Recount-project → mapped Linear-project remains 1:many. Historical human allocations remain independent of current issue membership. A run's source metadata can change without retroactively moving accepted human time.

## 7. Concrete experience

The daily view has **Your time** above **AI work** on the same clock axis. Human intervals show project, Activity, and primary issue. AI rows show source, work item, reported state, and a result link. Several AI rows can overlap freely.

Selecting a human interval shows captured evidence privately and relevant runs nearby. Recount can suggest “Development · Checkout · reviewed run A” and explain the association. Starting a run does not automatically assign all subsequent personal time to it. A run becoming ready can surface a result card without automatically switching the current human allocation.

Review concentrates on meaningful uncertainties: unclassified blocks, overlapping allocations, unknown run state, and results awaiting review. Do not demand a decision for every observed window transition. Bulk acceptance should show what is being accepted and skip unresolved conflicts.

Project and issue pages answer two adjacent questions: “How much of our time went here?” and “What delegated work happened here?” Display separate human and agent figures, not a universal effort number. Human involvement entries remain subject to their existing access policy; a common issue does not grant coworkers access to one another's private history.

For v1, a source-level run-completion event can create an “available result” card. Reviewed is an explicit lightweight action. No elaborate approval system or attempt to infer business success is required.

## 8. Scope: what to build and what to defer

**First, make human accounting coherent.** Add workspace Activities, optional Linear issue links, captured-history review, and overlap-aware totals. Keep the existing timer/manual entry paths. Suggested intervals should not create duplicate time over accepted entries.

**Then ship one real agent connector as part of the first AI-aware release.** A read-only source with stable execution IDs, result links, and lifecycle signals is enough to populate the parallel lane. Claude Code's documented telemetry is a candidate for an initial feasibility spike, not a verified connector already available in Recount. Use only fields needed for state, timing, and association; do not import full prompts or tool contents by default.

The connector's release gate is concrete: demonstrate two overlapping executions, one waiting period, one result, and one lost connection; establish which durations are observed and which remain unknown. If trustworthy execution timing is unavailable, ship visible session state and results without a runtime headline. An entirely manual “AI” label is not completion of this release.

Do not assume the existing Linear connection supplies that telemetry. Linear's agent-session webhooks are sent to the specific agent they concern; an ordinary Recount integration is not automatically an observer of every other agent. Linear remains the shared work-item reference while runtime evidence comes from an authorized provider or local adapter. [Linear webhook scope](https://linear.app/developers/agent-interaction).

**Add deeper inference and automation after those foundations.** Learn from corrected project/issue matches, supply conservative suggestions, and later explore write-back. Defer universal agent coverage, automated billing decisions, arbitrary weighted allocation, generic label administration, and “hours saved” estimates.

This sequence preserves a meaningful product boundary: Recount is a personal work-reconstruction and delegation-awareness tool. It does not need to become an agent orchestrator or infrastructure monitoring console.

## 9. Fit with the current repository

The current [glossary](/Users/semstassen/projects/personal/recount/CONTEXT.md) permits overlapping Completed Time Entries and limits a member to one Timer. The [time storage schema](/Users/semstassen/projects/personal/recount/packages/db/src/schema/time-tracking.ts) enforces the running-entry limit but does not forbid completed overlaps. The [completed-entry schema](/Users/semstassen/projects/personal/recount/packages/modules/src/time-tracking/time-entry/completed-time-entry.ts) validates interval order, not cross-entry overlap. Thus the proposed personal-total policy is a new reporting decision, not an existing invariant.

The browser-safe [screen-observation contract](/Users/semstassen/projects/personal/recount/packages/interface/src/platform/screen-observation.ts) currently exposes status and app-name summaries. It does not yet expose the interval evidence or agent events this experience requires. Screenpipe activity alone is not an agent telemetry integration.

Keep raw Recorded Activity local, as specified in [ADR-0007](/Users/semstassen/projects/personal/recount/docs/adr/0007-separate-capture-intent-from-history-availability.md). Transfer into workspace-owned entries or run records must have explicit ownership and access rules. Do not copy Rize's cloud inference assumptions into this feature implicitly. Keep domain allocation rules inward, provider imports and read services in runtime-server, and host access behind the existing interface boundary in the [architecture guide](/Users/semstassen/projects/personal/recount/docs/module-and-runtime-architecture.md). No new optimistic runtime or Screenpipe dependency update is implied.

Personal elapsed time is conceptually scoped to the person, not to a particular membership. Current workspace authority does not permit a tenant to inspect another tenant's entries to resolve overlaps. Scope the first implementation's reconciliation to the visible workspace and label it accordingly; a truly cross-workspace personal total requires a separate owner-authorized aggregation design. Do not imply universal deduplication while that coverage is absent.

## 10. Counterarguments and deliberate trade-offs

| Alternative | Why it is attractive | Why I would not choose it as the default |
| --- | --- | --- |
| Multiple Activities per entry | Very little data-model change; accommodates several descriptions | Does not identify parallel executors or allocate duration; reports become ambiguous |
| Permit all overlapping timers and sum everything | Captures every concurrent claim without asking questions | Inflates a person's total and merges autonomous execution with involvement |
| Make every human and agent the same type of worker | Uniform dashboards and schema | Human time, run elapsed time, and nested execution have different semantics and access requirements |
| Only track human time | Smallest clear time-tracking product | Misses the delegated work that makes the user's AI-era workflow distinctive |
| Measure everything as weighted attention | Mathematically elegant and handles divided focus | Capture cannot measure cognitive fractions; constant percentage editing is unacceptable overhead |

The recommended approach costs an extra concept and a second timeline lane. That complexity represents a real difference in the work, whereas arbitrary multi-label time totals hide it. Keep the two quantities separate in storage and reporting, but connected in the interface.

## 11. Acceptance scenarios and validation

| Scenario | Required result |
| --- | --- |
| Two agents run during an hour of human work | Human total remains 60 minutes; independent run durations can exceed 60 |
| Agent runs overnight while user is absent | No inferred overnight human work |
| Agent waits for permission | Waiting or unknown, according to source evidence; no invented active execution |
| Meeting overlaps code editing | Context preserved; one personal-time total; conflict or chosen primary allocation visible |
| Parent run contains three subagents | No inclusive parent-plus-child runtime total |
| Two teammates review the same run | Two separate human contributions; one imported run |
| Run ends but output is rejected | Finished execution does not imply accepted result or closed issue |
| Generic AI window has no issue identity | Leave issue unknown; do not confidently guess from app name |
| Source disconnects or delivery repeats | Unknown/stale state or idempotent update, not endless running or duplicate run |
| Local evidence expires | Accepted human entries and intentional issue links survive |
| Multi-issue planning | Project-level allocation remains valid without fabricated issue splits |
| Two workspaces contain overlapping work | No disclosure across tenants; aggregation coverage stated explicitly |

Evaluate the prototype by whether a user can explain the worked hour correctly, locate unattended execution, see which results need review, and correct an allocation without editing dozens of fragments. Measure review effort, allocation corrections, unresolved overlap, and source-state coverage. Do not optimize merely for a high automatic-tagging rate.

The proposed product direction is therefore specific: **one coherent personal-time history, many concurrent agent runs, and explicit links to the work they advance. Activities classify involvement; labels describe it; agent runs represent delegation.**
