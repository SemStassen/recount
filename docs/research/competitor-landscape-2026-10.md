# Recount competitor landscape

Researched and accessed: **2026-10-16**. Scope: first-party public product, pricing, and support pages. This is market evidence and product judgment, not implementation policy. No competitor was installed or independently tested; documented workflows and marketing promises are not measured accuracy, reliability, adoption, or security guarantees.

## What the evidence changes

Automatic capture, private activity history, AI project suggestions, and review before sharing already exist together. Recount should compete on how quickly someone produces a trustworthy, usable record of client work. A private AI timeline alone does not establish a differentiated paid product. This is an inference from the products below, not evidence of customer willingness to pay.

The nearest comparisons are Timely and Rize for automatic client/project timesheets; Timing and Memtime for private desktop reconstruction; RescueTime for capture plus productivity and timesheets; Dayflow for inexpensive screen-context summaries. “Memory” is Timely's capture application, not a separate competitor. Timing is the separate product at timingapp.com.

## Compact comparison

Prices are advertised equivalents per user/month unless stated otherwise; annual billing is paid upfront. Taxes, location, promotions, and future changes can affect checkout. “Not verified” means this research did not establish the claim, not that the feature is absent.

| Product | Capture → useful output | Privacy boundary | Price evidence | Platform / integrations |
| --- | --- | --- | --- | --- |
| **Timely** | Private activity history → AI-drafted timesheets; billable reporting, budgets; PDF/CSV/XLS exports. | Activity remains private to its owner; reviewed timesheets become visible to colleagues. Raw history is uploaded to Timely. | Starter **$9 annual / $11 monthly**, Premium **$16 / $20**, Unlimited **$22 / $28**. Starter: 20 projects, five users. | Memory: Mac/Windows; web and mobile review. Calendar, task/project, accounting integrations. [Pricing](https://www.timely.com/pricing/), [privacy](https://www.timely.com/privacy/), [downloads](https://www.timely.com/downloads/). |
| **Timing** | Automatic Mac activity → project rules and manual entries → customizable reports. | Local capture with optional sync; team administrators see team-project time, not members' apps/documents/websites or personal-project time. | Professional, Expert, Connect tiers; exact currency amounts **not verified** because fetched pricing text omitted them. 30-day trial advertised. | Mac capture; web team reporting. Connect lists two-way Linear/ClickUp/Clio, API/Zapier and MCP. [Pricing](https://timingapp.com/pricing?lang=en), [team FAQ](https://timingapp.com/help/teams-faq), [product](https://timingapp.com/?lang=en). |
| **Rize** | Live activity entries → AI client/project/task suggestions → approve/edit, split/merge, billable entries and reports. | Metadata capture without screenshots; pause, exclusions, field controls, redaction. | Basic **$9.99**, Pro **$23.99**, Max **$39.99**, annual. Team **$29.99 annual / $39.99 monthly**, two-seat minimum. AI credit allowances/overages apply. | Mac/Windows; API, webhooks, Zapier/MCP advertised. [Pricing](https://rize.io/pricing), [tracking](https://docs.rize.io/automatic-tracking/tracking-overview), [review](https://docs.rize.io/automatic-tracking/time-entry-inbox), [setup](https://docs.rize.io/getting-started/first-time-setup). |
| **Memtime** | Local automatic activity log → selected project time entries → reports or export to connected project software. | Raw automatic timeline stays on device; authorized entries can leave through integrations. No raw-history device sync. | Annual Basic **€12**, Connect **€18**, Premium **€25**. Quarterly equivalents €15/€22/€30; two-year €10/€15/€20. | Windows/Mac/Linux. Basic calendars; Connect adds project-software sync; Premium adds call integrations. [Pricing](https://www.memtime.com/pricing), [privacy](https://www.memtime.com/features/built-for-privacy), [install](https://knowledgebase.memtime.com/en/how-to-install-memtime). |
| **RescueTime** | App/site tracking → project autocompletions and timesheets, alongside focus/blocking features. | Include/exclude app/site controls; activity is processed by the service. AI fallback is optional. | Annual Focus Solo **$7**, Solo+ with Timesheets **$12**, Team **$10**, Team+ **$16**. Monthly amounts not verified. | Desktop installation is required for automatic activity; full OS/version matrix and integration inventory not verified here. [Pricing](https://www.rescuetime.com/pricing), [setup](https://help.rescuetime.com/article/427-getting-started-with-rescuetime-timesheets), [privacy](https://www.rescuetime.com/privacy). |
| **Dayflow** | Screen activity → draft timeline, daily/weekly updates, Markdown export. No invoices/payroll approvals documented. | Local recordings; local model, own provider, or managed analysis. Cloud modes can receive selected screenshots. | Free open-source app/local or own-provider mode; managed Pro **$20 monthly**, enterprise custom. Own provider charges are extra. | macOS 14+; Windows waitlist. Local MCP/CLI assistant access. [Product details](https://www.dayflow.so/product-details/), [pricing](https://www.dayflow.so/pricing/). |

## Workflow findings that matter before launch

### Trust must cover collection and publication separately

Timely explicitly says AI timesheets are not shared without user review and approval; linked memories remain private even when the time entry is public. Its raw timeline is nevertheless cloud stored. Its download flow is install, sign in, then grant access. These are distinct privacy claims: private from a manager does not mean stored locally. [Timely privacy](https://www.timely.com/privacy/), [setup](https://www.timely.com/downloads/).

Rize documents app/window/URL/timestamps rather than content capture. Its privacy settings include app/site exclusions, domain-only URLs, disabling titles, manual redaction, and scheduled redaction. Mac permission guidance explains why Screen Recording permission is requested despite no screenshots, then asks users to verify the first entries appear. [Rize capture controls](https://docs.rize.io/automatic-tracking/tracking-overview), [onboarding](https://docs.rize.io/getting-started/first-time-setup).

For teams, Rize markets a member-controlled review gate: edit, reassign or delete before sharing; managers receive approved utilization/billability data rather than raw activity logs. This is its published promise, not an independently verified authorization test. [Rize team privacy](https://www.rize.io/automatic-time-tracking-without-surveillance).

Memtime keeps raw activity offline, permits exclusions and deletion of individual recorded activities, and exports only user-authorized data through integrations. Its “safest” and “no breaches” slogans are vendor marketing, not security conclusions established here. [Memtime privacy](https://www.memtime.com/features/built-for-privacy).

**Implication for Recount:** if screenshots/OCR/audio are collected, explain exactly why richer evidence improves the result enough to justify that access. Show capture status, pause, exclusions, retention/deletion and publication boundaries before asking for trust. Define separately what stays local, what is sent for analysis, and what a workspace member receives. Avoid calling cloud-assisted processing entirely local.

### Review quality is a primary product feature

Rize's review panel shows supporting titles/apps/events, edits time range/description/billability, exposes recommendation confidence and reasoning, and supports accept-next, merge, split and regeneration. That establishes a concrete competitive baseline for correction and verification; it does not prove its suggestions are accurate. [Rize review panel](https://docs.rize.io/automatic-tracking/time-entry-inbox).

RescueTime documents a staged matching sequence: calendar, explicit document/activity links, keywords, past entries, then optional AI fallback. It openly describes manual work at the start and learning from corrections. Its setup also covers offline time, scheduled review reminders, project rates and optional targets. [RescueTime getting started](https://help.rescuetime.com/article/427-getting-started-with-rescuetime-timesheets).

**Implication for Recount:** an explicit unknown/unassigned state, easy split/merge/edit, manual missing-time entry, and visible supporting evidence matter more than maximizing the number of automatic suggestions. Never silently turn an uncertain guess into billable truth. A rule that the user understands can be more useful than another opaque AI pass.

### Useful output creates the economic reason to pay

Timely includes billable rates and exports at its entry tier; richer project/accounting synchronization moves into Premium. Memtime explicitly positions Basic for people without project software and Connect for exporting to it. Rize lists client PDF/CSV and scheduled reports in Pro. Its page also says individual plans differ only by credits despite the feature cards showing additional Pro features: that internal inconsistency needs checkout/support verification. [Timely plans](https://www.timely.com/pricing/), [Memtime plans](https://www.memtime.com/pricing), [Rize plans](https://rize.io/pricing).

Timing separates private activity from team-project totals and gives administrators centralized billing exports. Its homepage advertises PDF, XLSX, CSV and HTML outputs plus a GrandTotal integration. [Team FAQ](https://timingapp.com/help/teams-faq), [Timing product](https://timingapp.com/?lang=en).

Memtime also offers a complement-to-existing-tools strategy: import a customer's project/task structure and send created time entries back into that system. A small agency can therefore adopt automatic capture without replacing its billing or project workflow. [Memtime integrations](https://www.memtime.com/integrations).

**Implication for Recount:** launch needs a complete path from evidence to edited, attributed time to a useful outward result. Date-range/project/client totals, billable status and a clean CSV can close this loop before full invoicing, payroll, broad integration coverage or enterprise dashboards. Choose any native integration through actual design-partner demand rather than counting competitors' connectors.

### Rich evidence faces a free alternative

Dayflow documents local screen recordings and a local timeline, with local models or cloud analysis choices. It exports Markdown for human review and explicitly warns that summaries can misinterpret work. Pro deletes processed screenshots under its policy but may retain activity data for sync; assistant access can also move retrieved data into the assistant conversation. [Product details](https://www.dayflow.so/product-details/). Its free tier includes capture and AI summaries with local/BYOK setup, while managed Pro sells convenience. [Pricing](https://www.dayflow.so/pricing/).

**Implication for Recount:** evidence-grounded client/project attribution, faster correction, and an exportable client-work record are stronger candidate advantages than generic daily summaries. Test that claim with users; competitor pages cannot validate it.

## What this research does not establish

- No measured accuracy, battery/CPU/storage cost, recovery from sleep/crashes, offline durability, or real review-time benchmarks. Run comparable recorded-work trials before making superiority claims.
- Pricing was read on the date above, not purchased. Timing's exact amounts, Rize's contradictory tier copy, and all regional/tax treatment remain uncertain.
- Timely's download page currently offers Mac/Windows, while some handbook text also mentions Linux. Do not promise Linux availability from that conflicting material.
- No independent security audit, legal compliance assessment, or verification of data deletion/AI provider retention occurred. Vendor claims about certifications or audit status are not adopted here.
- No claim that competitors lack a feature solely because it was not found. Manager approval, payroll approval and a user's approval of an AI draft are different workflows.
- Clef searches resolved to unrelated AI operating-layer/developer products; a relevant time-tracking competitor was not verified and is omitted.
- Broad manual/billing incumbents (Harvest, Toggl Track, Clockify) are relevant switching alternatives but were outside this direct automatic-evidence comparison. Their existence is a reason to validate compatibility/output with customers, not a reason to reproduce their entire feature sets.

## Recommended validation questions

1. Can a billable professional reconstruct one real workday, correct suggestions and produce an acceptable client report faster than their current process?
2. Does richer screen context materially improve mixed-client attribution over window-title/URL rules, and will users grant the necessary permissions?
3. Can users explain what is captured, what leaves the machine and who sees the final entries after onboarding?
4. Which single destination is used to bill or report time today? Is CSV sufficient for the first cohort?
5. Will people pay for this completed workflow when free screen summaries and cheaper metadata trackers are available?
