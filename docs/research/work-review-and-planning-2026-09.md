# Work review and planning discovery

Research date: 24 September 2026. Purpose: identify promising product problems for Recount, a modern opinionated alternative.

## Finding

The most promising hypothesis is **help people confirm an honest account of their work with very little effort, then help teams make better commitments from it**. The opportunity spans the handoff between actual work, billable work, and future capacity. These are different things and should remain distinguishable.

This is a product inference from the evidence below, not validated market demand. A nicer timer, automatic tracking, privacy, and combining planning with tracking are already competitive features. The harder opportunity is reducing the ongoing reconciliation work while preserving trust.

## Scope and confidence

- Focus: knowledge-work agencies, consultancies, and client-service teams. This is a working segment choice, not a user-confirmed target. Solo users provide useful evidence about capture and pricing, but do not establish team purchasing demand.
- Recent evidence: primarily 2025–September 2026, with particularly fresh September 2026 Toggl forum discussions. Publication dates below come from dated posts/reviews or explicitly noted search-index dates, not a page's “2026” title or crawl date.
- Method: qualitative, purposive desk research. Search for firsthand experiences; inspect replies, vendor responses, and official documentation to distinguish perceived friction from missing capabilities. This is not a representative survey, market-size estimate, or statistical ranking.
- Sources: original Reddit posts/comments, customer reviews hosted by Capterra/G2, and users in an official product forum. Reddit identities are unverified; review platforms include incentivized reviews. Promotional replies and vendor comparison articles were excluded as evidence of customer pain.
- “Repeated” means encountered in separate discussions or products in this sample. It does not mean a measured proportion of customers. A single release can produce many correlated complaints.
- Some Reddit relative timestamps conflict with search-index dates. Where relevant, retain the indexed date as approximate and do not infer precise chronology from “months ago.”

## What people are annoyed by

### 1. Reconstructing a fragmented day becomes a second job

**Evidence.** A consulting tech lead describes handling multiple teams, individual work, and interruptions while having to log a full day in Jira. A respondent describes building a spreadsheet with macros to handle the classification burden. The thread was indexed in September 2026; its relative timestamps are inconsistent. Separately, a June 2025 advertising discussion describes extensive manual clicking and repeated Friday reminders. [Tech lead discussion](https://www.reddit.com/r/ExperiencedDevs/comments/1wm5xnb/time_tracking/), [advertising discussion](https://www.reddit.com/r/advertising/comments/1l3xqdd/what_program_do_you_use_for_timesheets/).

**Why it matters.** People must remember context changes and then translate them into billing categories. A timer reduces neither problem when someone forgets to switch it.

**Opportunity hypothesis.** A short daily review built from optional private evidence, with quick split, merge, reassignment, and manual additions for off-computer work. Measure correction time, not just how much activity was captured.

**Confidence:** repeated qualitative signal; no reliable estimate of minutes lost across the market.

### 2. Correcting time is more work than recording it

**Evidence.** On Clockify's review page, Daniel W. (3 June 2026) finds inserting entries while a timer runs awkward; CAKE suggests duplicating an existing entry as a workaround. Radhika M. (5 June) reports forgetting to start the timer, and Haley D. (30 March) reports mobile limitations and sync issues. The first two reviews are labeled incentivized; Haley's is non-incentivized. These are reported experiences, not a verified claim that reminders or editing capabilities are absent. [Clockify customer reviews](https://www.capterra.com/p/169607/Clockify/reviews/).

**Opportunity hypothesis.** Treat recovery as a core workflow: obvious unsynced status, reliable saved entries, quick backfilling, reversible edits, and no disruption to the current timer. Reliability is a prerequisite, not a standalone positioning claim.

### 3. Timesheets feel like an interrogation, so the data becomes political

**Evidence.** A professional-services worker reports conflicting instructions about matching planned hours versus reporting actual work, alongside pressure to keep utilization high. A July 2026 agency designer describes having to justify messages, transitions, and breaks. These are complaints about workplace expectations as much as interfaces. [October 2025 discussion, indexed date](https://www.reddit.com/r/auscorp/comments/1o2roc3/i_hate_timesheets/), [27 July 2026 agency discussion](https://www.reddit.com/r/GraphicDesigning/comments/1v87oy9/tired_of_time_tracking_in_agency/).

**Opportunity hypothesis.** Keep worked time, client billing adjustments, and planned allocation separate. Make internal coordination and unplanned work legitimate categories. Explain variances without requiring actuals to fit the budget. Show the contributor something useful: interruptions, overload, and effort that would otherwise go unnoticed.

**Limit.** Software cannot fix a buyer who wants employees to fabricate profitable-looking numbers. An employee-friendly promise must match the buyer's management philosophy.

### 4. Managers discover missing data when they are already invoicing

**Evidence.** An Xero Projects user says missing hours surface at month-end, when recalling work from three weeks earlier is difficult. They want a simple weekly view of submission completeness. The thread was indexed 1 April 2026. Vendor accounts appear in replies; the original user's experience is the evidence here. [Original post](https://www.reddit.com/r/smallbusinessuk/comments/1s9ok70/agency_owners_how_do_you_keep_track_of_whether/).

**Opportunity hypothesis.** Make “ready to invoice/plan” a visible state: unreviewed, confirmed, unresolved. Direct reminders to the people with missing information. Do not equate logged hours with productivity or assume a low total is missing time without considering leave and work schedules.

**Confidence:** specific single-post buyer problem, reinforced by reminder complaints elsewhere; purchasing urgency remains untested.

### 5. Calendar automation can produce false workload

**Evidence.** In Toggl's forum on 9 September 2026, Vanessa Runka reports calendar events, tasks, focus blocks, and out-of-office entries all contributing planned time, with no satisfactory way to remove some imported allocations. Another user corroborates exclusion problems with a mixed personal/work Outlook calendar on 18 September. This is a reported current integration problem; the thread does not establish that all customers experience it. [Original discussion](https://community.toggl.com/t/google-calendar-integration-planned-time/5092).

**Opportunity hypothesis.** A calendar event is evidence, not proof of work or an automatic additional allocation. Offer source-specific rules, ignore/exclude controls, clear links between planned and completed work, and duplicate detection. Keep tentative work distinct from committed work.

### 6. Product changes break workflows people have depended on for years

**Evidence.** Clockify users complained in a June 2026 thread about notice, access to historical billing information, and migration work. CAKE's dated 21 April announcement confirms that billable hours and CSV/Excel report export moved to paid plans and the free plan became limited to five users. Crucially, the support response distinguishes paid report exports from a raw workspace export that remains available; this is not evidence that all historical data was deleted or impossible to export. [User thread](https://www.reddit.com/r/clockify/comments/1u4b8g5/i_have_3_days_to_get_years_of_data/), [official announcement](https://cake.com/blog/news/clockify-announces-free-plan-changes/), [workspace export guidance](https://clockify.me/help/administration/deleting-account).

Toggl's 9 September CSV complaint was marked solved by its author on 10 September. It illustrates transition pain, not a still-missing capability. [Resolved Toggl thread](https://community.toggl.com/t/bring-back-the-csv-export/5084).

**Opportunity hypothesis.** Preserve usable history and exports, explain changes directly, and provide a migration preview that reconciles totals and billability. Predictability may be a stronger differentiator than a lower price. Complaints from free users do not establish willingness to pay.

### 7. Combining tools can make basic work more cumbersome

**Evidence.** In Toggl's early-access discussion, users asked about migration, flexible weekly schedules, and logging against a project without creating a task. Those posts are from August 2025 and should not be treated as an inventory of current missing features. In the June–September 2026 official announcement thread, users still describe confusion between apps and a missing default-project workflow. [Early-access feedback](https://community.toggl.com/t/your-first-feedback-about-toggl-2-0/2618), [official announcement and user replies](https://community.toggl.com/t/toggl-2-0-for-toggl-track-users-your-questions-answered/4798).

**Opportunity hypothesis.** Allow immediate recording with minimal classification, followed by enrichment. A work interval should not require a fully specified task hierarchy. Keep the common path short as planning features grow.

### 8. Keeping the resource plan believable requires duplicate upkeep

**Evidence.** A 10-person agency describes a large spreadsheet with editing bottlenecks, stale information, and constant chasing (31 March 2026). A Productive project manager reports updating resourcing and budgets separately (1 September 2025). A Float consultant wants booking changes to flow to and from Asana (15 April 2026); this is not proof that Float lacks an Asana integration. [Agency discussion](https://www.reddit.com/r/projectmanagement/comments/1s8yhc5/how_did_you_replace_spreadsheets_for_project/), [Productive review](https://www.capterra.com/p/169710/Productive/), [Float reviews](https://www.g2.com/pt/products/float-com/reviews).

**Opportunity hypothesis.** Change a commitment once, then expose its effect on capacity, remaining work, and budget. Show when inputs were last confirmed and where synchronization needs attention. Avoid presenting a stale plan with unwarranted precision.

### 9. The schedule is hard to manipulate, and useful answers still require Excel

**Evidence.** A Float agency technology director describes an overwhelming schedule and accidental whole-day allocation, requesting undo (10 February 2026). A Resource Guru reviewer requests more customizable reports (5 February 2025); the vendor's March response recommends exports and pivot tables. [Float reviews](https://www.g2.com/pt/products/float-com/reviews), [Resource Guru review and response](https://www.capterra.com/p/134429/Resource-Guru/reviews/).

**Opportunity hypothesis.** Give contributors a simple commitments view and planners an editable allocation view with clear units and undo. Prioritize a few decisions—what is overcommitted, what changed, and what needs moving—over an expansive generic reporting builder.

### 10. Paying for every scheduled person can feel disproportionate

**Evidence.** A manufacturing/engineering planner scheduling 25–30 people, with only one or two editors, says per-resource charges block otherwise plausible tools (17 February 2025). This is a concrete pricing objection from an adjacent segment, not evidence that agencies prefer editor-based pricing. [Original discussion](https://www.reddit.com/r/manufacturing/comments/1irre4t/resource_planning_platformssoftware/).

**Opportunity hypothesis.** Test how buyers think about occasional contractors, viewers, and placeholders before choosing a pricing unit. Do not build a broad pricing strategy around one price-sensitive anecdote.

The planning evidence register below preserves source-specific qualifications, counterexamples, and historical cases.

## Where to concentrate discovery

These priorities reflect the quality and relevance of this qualitative sample, not market-frequency scores.

| Priority | Problem | Who feels it | Next decisive test |
| --- | --- | --- | --- |
| First | Reconstructing and correcting a fragmented day | Contributor | Observe a daily review against their existing method. Does total effort fall? |
| First | Repeated reconciliation between actual work and future commitments | Operations lead / project manager | Follow a real staffing change through every system; measure the update work. |
| Essential constraint | Pressure to fit actuals to plans; uncertainty about privacy | Contributor and ethical buyer | Test visibility comprehension and willingness to record accurately. |
| Essential constraint | Sync reliability, reversible edits, history and export continuity | Both | Test recovery and a trial migration with existing data. |
| Later or segment-specific | Sophisticated reporting, retainer rules, hiring simulation, alternative seat economics | Specialized buyers | Establish repeated purchasing demand before widening scope. |

## Competition that challenges the opportunity

| Proposed differentiator | What already exists | Implication |
| --- | --- | --- |
| Private automatic memory of work | Timely's April 2026 handbook says Memory data is visible only to the individual; logged time and private memories are distinct. [Handbook](https://www.timely.com/help/handbook/privacy/can-my-boss-see-my-data/) | Privacy plus automatic capture is established competition. Validate whether Recount's local storage and review experience improve adoption. |
| Time tracking plus capacity planning | Toggl explicitly describes this direction in its June 2026 announcement. [Announcement](https://community.toggl.com/t/toggl-2-0-for-toggl-track-users-your-questions-answered/4798) | The category combination is occupied. Compete on a specific workflow and segment. |
| Transparent changes to timesheets | Harvest documents an activity log showing edits, who made them, and visibility to the affected person; its overview places the feature on Premium. [Timesheet log](https://support.getharvest.com/hc/en-us/articles/20100321217933-Time-activity-log), [availability](https://support.getharvest.com/hc/en-us/articles/20100531286157-Activity-log-overview-and-FAQ) | Auditability is useful but not unique. |
| No screenshots or employee surveillance | Harvest explicitly says it does not capture screenshots, chats, websites/apps, or GPS. [FAQ](https://support.getharvest.com/hc/en-us/articles/13832425804045-Harvest-activity-monitoring-and-tracking-FAQ) | Screen capture can increase adoption friction even when local and private. Offer a useful capture-free path. |

These are documented capabilities, not hands-on quality assessments. Do not infer competitor deficiencies from a capability omitted in this small sample.

An especially useful counterexample: a March 2025 user who struggled to spot 175% allocation across spreadsheets later reported that Runn closely matched their desired solution. Cross-project capacity visibility is a real need that existing specialists can already satisfy. [Original post and follow-up](https://www.reddit.com/r/projectmanagement/comments/1j8wrfx/software_recs_for_resource_and_staff_assignments/).

## A focused product hypothesis for Recount

**Suggested initial customer:** an agency or consultancy with roughly 10–50 people, several concurrent client projects, an existing issue/project tool, and a recurring Friday timesheet/Monday staffing ritual. The size band is a recruitment hypothesis, not a research finding.

**Proposed promise:** “Confirm your day in minutes. Plan next week from work you can trust.” This is a target outcome to test, not a performance claim.

Suggested sequence:

1. **Earn contributor adoption.** Fast manual entry plus optional private reconstruction; keyboard-friendly review; simple corrections; visible privacy boundaries. The result is user-confirmed time, not unreviewed activity presented as fact.
2. **Make the data operational.** Show whether a project/week is ready for review, what remains unresolved, and where actual work differs from the plan. Preserve actual effort separately from billing decisions.
3. **Close the planning loop.** Compare confirmed actuals with weekly commitments and remaining effort. Show capacity exceptions with their causes and freshness. Let a planner make a decision without reconciling multiple spreadsheets.

This report is not authorization to change Recount's domain or access rules. The current CONTEXT.md makes recorded activity local and work private to its owner in the minimum product. Shared planning/reporting would be a later product and architecture decision.

Avoid expanding the first version into full project management, payroll, surveillance, or a general-purpose enterprise resource system. Each adds a different buyer and adoption problem. Generic AI auto-fill is also insufficient if reviewing its mistakes takes as long as entering time.

## What to validate before committing to the roadmap

Recruit paired contributors and operations/project leads from 6–8 target firms. Include happy customers of existing tools, recent switchers, and teams that abandoned tracking. The sample is for discovery, not prevalence measurement.

Ask for a walkthrough of the most recent real event:

- “Show me how you completed last Friday's timesheet. Where did you reconstruct or guess?”
- “Show me the last change to somebody's allocation. Which other places needed updating?”
- “When did incomplete or incorrect time last change an invoice or staffing decision?”
- “What happens when actual hours exceed planned hours? Who can change what?”
- “Which recorded information would you be unwilling to collect, even if only you can view it?”
- “What would prevent a switch: history, invoicing, integrations, procurement, or training?”
- “Which problem already costs enough that you would pay to remove it?”

Prototype one daily review and one weekly planning session using their own anonymized examples. Measure baseline versus prototype: time to confirm a day, correction count, missing-entry age, time spent reconciling a staffing decision, and whether users correctly understand visibility. Request an actual paid pilot rather than relying on enthusiastic feature feedback.

Suggested falsification checks: stop treating automatic capture as the primary wedge if most target contributors refuse it; reconsider the combined product if buyers need capture or planning but do not value their connection; reconsider the segment if existing tools solve the workflow through simple configuration. Specific numerical success thresholds should be chosen from observed baselines before the pilot, not invented from these posts.

## Source handling notes

The strongest fresh observations are explicit workflow complaints and workarounds. Broad “best time tracker” Reddit threads frequently attract promotion and were not used as evidence of preference or prevalence. Capterra/G2 aggregate sentiment summaries were not counted as independent firsthand observations. Some review pages were available through indexed full review text while direct opening returned an unsupported-content error; these sources are cited as indexed review evidence, not fully navigated pages.

No software was changed or tested. Findings reflect public evidence available on the research date; unresolved user reports are not reproduced bugs.

## Planning evidence register

Each entry is one review or original discussion. Dates are the displayed review/post dates, not the page's SEO year or crawl date. Reviewer claims describe their experience at that time; they do not prove a feature is still missing today.

### R1 — Spreadsheet editing becomes an information bottleneck

- **Date/persona:** 2026-03-31, original poster `cool_girrl`, 10-person agency.
- **Pain:** Projects, resourcing and budgets share a giant spreadsheet. Few people can edit, updates lag, and the poster must chase numbers. Wants the combined workflow without maintenance becoming a full-time job.
- **Strength:** Specific first-person workflow; identity and commercial independence unverified. Thread also contains self-promotion, which is excluded from evidence.
- **Counterpoint:** Other commenters argue edit permissions and process ownership may solve this without new software. This is an adoption/design problem as much as a feature gap.
- **Source:** [How did you replace spreadsheets for project tracking, resourcing and profitability?](https://www.reddit.com/r/projectmanagement/comments/1s8yhc5/how_did_you_replace_spreadsheets_for_project/)

### R2 — Overcommitment hides across project plans

- **Date/persona:** 2025-03-11, `NonCreativeHandle`, manager allocating staff to multiple projects for months.
- **Pain:** Spreadsheet makes it easy to miss overlapping commitments—for example, a person allocated 75% on one project and 100% on another.
- **Strength:** Concrete first-person scenario with numerical example; one anecdote.
- **Important counterevidence:** In a follow-up, the same poster says Runn's interface, placeholders and potential projects are effectively what they had envisioned. This validates the job to be done, not an unserved market.
- **Source:** [Software Recs for Resource and Staff Assignments](https://www.reddit.com/r/projectmanagement/comments/1j8wrfx/software_recs_for_resource_and_staff_assignments/)

### R3 — Per-resource pricing can block adoption when few people operate the tool

- **Date/persona:** 2025-02-17, `SignificantStar8`, manufacturing/engineering planner. Scheduling 25–30 people; approximately five need view access and only one or two edit.
- **Pain:** Float and Resource Guru appear workable, but paying monthly for every scheduled person feels unaffordable for the company. Existing MS Project is less suitable for casual web access by leads and management.
- **Strength:** Specific purchase barrier and seat/access mismatch; single budget-sensitive buyer. No inference about current prices or general willingness to pay.
- **Source:** [Resource planning platforms/software recommendations](https://www.reddit.com/r/manufacturing/comments/1irre4t/resource_planning_platformssoftware/)

### R4 — Resource changes and budget changes require duplicate upkeep

- **Date/persona:** 2025-09-01, Julia M., project manager in management consulting; Productive user, previously Avaza.
- **Pain:** Reports resourcing bugs and wants a simpler connection to budgets to avoid updating in two places.
- **Strength:** Named review, explicit workflow friction. Capterra labels it vendor referred and incentivized. Overall rating is 5/5, so this is friction within a liked product, not evidence of imminent churn.
- **Source:** [Productive reviews — “Productive for collaboration”](https://www.capterra.com/p/169710/Productive/)

### R5 — Reporting pushes users back into spreadsheets

- **Date/persona:** 2025-02-05, Garofi E., sales representative in retail, Resource Guru user for 1–2 years.
- **Pain:** Wants more customizable reporting.
- **Strength:** Capterra labels this non-incentivized; specific feature area, limited detail. Vendor reply on 2025-03-12 recommends downloaded reports and pivot tables, confirming an export-based workaround at that date.
- **Source:** [Resource Guru reviews — “Resource Guru is quite effective for resource management”](https://www.capterra.com/p/134429/Resource-Guru/reviews/)

### R6 — A clear planner does not answer deeper profitability questions

- **Date/persona:** 2025-10-28, Roberto P., principal consultant, company with at most 50 employees; Float.com.
- **Pain:** Likes quick visual planning, but says reporting makes it difficult to investigate project profitability and time-tracking insights beyond surface-level information.
- **Strength:** Named first-person review. G2 search extraction exposed review text, but the direct page failed to open. Treat as lower verification than fully opened pages; incentive attribution was not clearly tied to this exact reviewer in the retrieved excerpt.
- **Source:** [Float.com G2 pros and cons, page 2](https://www.g2.com/products/float-com/reviews?page=2&qs=pros-and-cons)

### R7 — Booking data does not follow the actual task workflow

- **Date/persona:** 2026-04-15, Krzysztof J., strategy consultant; Float.com.
- **Pain:** Wants bookings automatically copied to/from Asana.
- **Strength:** Vendor-invited, incentivized, machine-translated G2 review. This does **not** prove integration absence: the page lists Asana.
- **Source:** [Float.com G2 reviews](https://www.g2.com/pt/products/float-com/reviews)

### R8 — The administrator understands the calendar; other users do not

- **Date/persona:** 2026-02-10, Amanda B., technology director at a billable agency; Float.com.
- **Pain:** Schedule overwhelms non-admin users; accidental mouse movements log whole days; wants undo.
- **Strength:** Translated G2 review; incentive status unclear. Vendor suggests filters and clarifies daily-versus-total allocation semantics.
- **Source:** [Float.com G2 reviews](https://www.g2.com/pt/products/float-com/reviews)

### R9 — Hiring scenarios do not fit comfortably into sprint tools

- **Date/persona:** 2025-01-03, startup using Linear and GitHub, original r/ProductManagement poster.
- **Pain:** Likes the execution tool but cannot readily model how hiring changes upcoming project dates, including join dates and different new-hire pace. Describes wanting something similar to a financial model.
- **Strength:** First-person unmet job; one reply reports the same challenge. Retrieved through indexed Reddit text; direct opening failed. No verification that specialist planning tools cannot solve it.
- **Source:** [Any tool recommendations for dynamic resource planning?](https://www.reddit.com/r/ProductManagement/comments/1hsdozo)

### R10 — Older evidence: daily allocation is the wrong unit for some creative work

- **Date/persona:** 2024-08-17, `NoElectricSheep`, owner of a four-person creative firm serving large clients. **Older than the preferred 2025–2026 window.**
- **Pain:** Client-driven shifts make plans unstable. Wants total effort spread across a delivery window and moved with the project. Finds Monday/ClickUp burdensome; likes Runn/Float usability but says their daily-effort model and task/Gantt handling do not fit.
- **Strength:** Rich first-person comparison with exact desired interaction. Historical usability evidence only; do not reuse the feature claims as a current competitive audit.
- **Source:** [Small creative team simple scheduling and resource management](https://www.reddit.com/r/projectmanagement/comments/1eu79i0)

## Source limitations and exclusions

- Complaint searches deliberately select dissatisfaction; most cited commercial reviews are positive overall. Do not conclude that users generally hate these products.
- Reddit identities, product usage and affiliations are unverified. Recommendation replies frequently contain advertisements. Only original, concrete workflows were used as core evidence.
- G2/Capterra page titles saying “2026” do not date the underlying reviews. Incentivized reviews are labeled where visible. Portuguese G2 content is machine translated and should not be quoted as original English wording.
- Generic vendor comparison pages, AI review summaries, and suspicious recommendation-heavy Reddit roundups were not treated as customer evidence.
- Runn appeared as positive counterevidence and in an older detailed comparison. This search did not establish a solid current first-person Runn complaint. Kantata and Teamwork searches did not yield sufficiently inspectable, dated, resource-specific complaints for inclusion; absence here is not evidence of satisfaction.
- Direct page retrieval failed for some indexed material, explicitly flagged in R6 and R9. All URLs were discovered in search results; dates are from retrieved source text, never guessed.
