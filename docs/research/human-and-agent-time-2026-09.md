# Human and agent time

Researched 2026-09-24. Question: how should Recount represent a person's involvement alongside concurrent delegated AI execution and result review?

These are product/reporting proposals. The [glossary](../../CONTEXT.md) permits overlapping Completed Time Entries and one Timer per member. Workspace Activities and experimental local Work Suggestions now exist; Agent Runs/connectors, issue links, and the reporting rules below remain unimplemented.

## Quantities to keep distinct

| Quantity | Meaning |
| --- | --- |
| Human involvement | Briefing, supervising, correcting, reviewing, integrating, and other work |
| Agent Run | One source-identified execution attempt/unit, with provider-defined states and timing |
| Clock coverage | Union of intervals during which at least one run was reported running |
| Result review | Human acceptance/rejection of output, distinct from execution finish and issue completion |
| Secondary context | Meeting, method, or associated work; does not create additional duration |

Keep one optional primary Activity per human entry, a shared Workspace catalog, and many independent Agent Runs. Splitting human intervals represents switching involvement; it cannot represent an agent continuing while the person works elsewhere. An agent is not a synthetic Workspace Member.

## Worked hour

Assume two independent sources provide comparable continuous-running intervals without waits:

| Time | Your involvement | Agent A: implement checkout | Agent B: research accessibility |
| --- | --- | --- | --- |
| 09:00–09:05 | Brief A — Development | Not started | Not started |
| 09:05–09:10 | Brief B — Research | Running | Not started |
| 09:10–09:30 | Design another screen — Design | Running | Running |
| 09:30–09:40 | Review A — Development | Result available | Running |
| 09:40–09:50 | Continue screen design — Design | Result reviewed | Running |
| 09:50–10:00 | Review B — Research | Result reviewed | Result available, then reviewed |

Your time is 60m: Development 15m, Research 15m, Design 30m. Run A reports 25m and B 40m, giving 65 independent run-minutes, while their combined clock coverage is 45m. Checkout's human involvement is 15m; its briefing-to-review span is 40m. None replaces the others, and “125 minutes worked” would combine unlike quantities.

A grouped presentation can keep briefing/review readable without turning the gap into one continuous human allocation. The run finishing, output being reviewed, and issue closing remain separate events.

## Proposed accounting rules

1. **Personal elapsed totals use accepted-interval union.** Clip to the reporting window before calculating. When overlapping entries conflict, reserve intersecting duration in a visible Needs allocation bucket rather than silently summing or inventing attention percentages. Same-allocation overlap can deduplicate totals while retaining records.
2. **Resolve each dimension independently.** If Project agrees but Activity conflicts, Project keeps its known duration while Activity remains unresolved. Missing Project/Activity is Unassigned/Unclassified; drafts stay outside accepted totals. Conflict-free portions remain reportable.
3. **Scope coverage to authority.** Initial reconciliation covers the visible Workspace. A cross-Workspace personal total needs separate owner-authorized aggregation; no tenant may inspect another tenant's entries to resolve overlap. Multiple people legitimately contribute separate person-hours.
4. **Keep overlapping contexts inspectable.** A call and code editing may coexist. The owner chooses primary allocation; capture cannot measure fractions of cognitive attention. Coherent blocks and split/merge avoid demanding a decision for every window change.
5. **Launching an agent does not start another human clock.** Briefing/review counts by the work advanced. Foreground AI use is not proof of idle time, and keyboard inactivity is not proof of unattended waiting. Explicit intent/correction must remain available.
6. **Report only source-supported execution.** Reliable intervals/waits can yield reported runtime; start/finish alone yields Run elapsed. Sparse state or window metadata does not establish continuous execution. Missing finish/disconnection becomes Unknown/last seen. Deduplicate source identities and handle late events.
7. **Preserve nesting.** Do not add an orchestration span to its included children or combine incomparable resource metrics. An aggregate is valid only when identities and inclusion rules are known. Source costs have the same inclusion problem and remain separate from duration.
8. **Track review explicitly.** A finished run may fail or produce rejected work. Reviewed/Needs changes and artifact links are useful; token counts, commits, runtime, or run count do not establish value or “hours saved.”

Optional labels can describe secondary context with non-additive subtotals; they do not solve concurrency. Prefer deriving “has linked runs” from a relationship. One primary issue can allocate human time; extra contextual links must not receive the full duration. Multi-issue planning may stay at Project level rather than invent a precise breakdown.

## Proposed relationships

| Relationship | Shape |
| --- | --- |
| Workspace → Agent Run | One-to-many; each imported run belongs to one Workspace |
| Source execution ↔ imported run | At most one imported identity per Workspace |
| Human initiator → run | One-to-many; initiator optional for scheduled/unknown executions |
| Run → reported execution intervals | Zero-to-many; none when reliable timing is unavailable |
| Parent → child run | Zero-to-many; one reported parent per child |
| Project / primary issue → run | Each optional on the run; association is not proof of full duration allocation |
| Human Time Entry ↔ Agent Run | Optional many-to-many involvement links |
| Entry ↔ secondary label | Optional many-to-many, deferred |

One execution spanning unrelated issues should remain Project-level or use source-provided child runs. Do not duplicate it per reviewer/issue. Accepted human allocation survives source metadata changes.

## Experience and validation gate

A daily view could align Your time and AI work on one clock axis, with evidence and linked results available on selection. Project/issue pages show adjacent human and agent values with existing privacy boundaries. Review focuses on unknown classifications, allocation conflicts, stale source state, and unreviewed results. Bulk approval must expose its selection and skip unresolved conflicts.

Before widening inference, validate human accounting and one authorized read-only agent connector. Demonstrate two overlapping executions, one wait, one result, and one lost connection; label unknown timing explicitly. Claude Code telemetry is a candidate for feasibility work, not an available Recount connector. Linear's agent-session webhooks target the relevant agent; an ordinary Recount integration is not an observer of every agent. Avoid importing full prompts/tool content by default.

Defer universal connectors, arbitrary weighted allocation, billing automation, generic label administration, and productivity estimates. Screen history can support review but cannot measure exact attention, autonomous execution, or counterfactual time saved. Current local suggestion evidence is not agent telemetry; raw Recorded Activity remains local under ADR-0007.

## Source evidence

| Evidence | What it supports, and what it does not |
| --- | --- |
| Rize separates labels from task/project/client structure, and offers editable suggestions. | A work-kind classification can coexist with issue references. This does not establish that foreground capture measures background agent execution. [Walkthrough](https://rize.io/guides/rize-walkthrough) |
| A Rize user reports poor Zoom/Codex metadata causing inaccurate suggestions; another asks to supply current-task intent. | More inference is not a substitute for explicit context and correction. These are individual reports, not prevalence estimates. [Metadata feedback](https://feedback.rize.io/p/incomplete-metadata), [intent feedback](https://feedback.rize.io/p/quick-capture-tasks-i-am-working-on-during-a-particular) |
| Anthropic describes an orchestrator delegating research to parallel agents. | Concurrent execution is real and relevant to product design. The article does not establish human time saved for an arbitrary user. [Engineering account](https://www.anthropic.com/engineering/multi-agent-research-system) |
| Claude Code telemetry distinguishes user/CLI active-time metrics, wall-clock interaction duration, and nested tool spans; tool spans can include permission waiting. | Durations have different meanings even within one source. Use source-defined metrics and separate waiting; do not add every parent and child span. These metrics still do not measure a person's complete workday. [Monitoring documentation](https://code.claude.com/docs/en/monitoring-usage) |
| Linear exposes agent sessions and activity-driven states. | Issues can connect human work and delegated work. A conversational “working” state is not proof of continuous execution. [Agent interaction](https://linear.app/developers/agent-interaction) |
| Timing supports overlapping time entries and documents counting overlap twice. | Overlap is a deliberate product choice in existing trackers, not inherently corrupt data. Recount must choose and label its own aggregation policy. [Timing time entries](https://timingapp.com/help/time-entries) |

## Acceptance scenarios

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

Evaluate whether readers can explain the worked hour, identify unattended execution and unreviewed results, and correct allocation without editing dozens of fragments. Measure correction effort, unresolved overlap, and source-state coverage. These are proposed validation criteria, not established benchmarks. No connector, reporting migration, comparative performance test, or product effectiveness measurement was performed.
