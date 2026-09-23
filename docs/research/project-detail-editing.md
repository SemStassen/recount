# Project detail editing in time tracking apps

Investigated 2026-09-23. Scope: first-party documentation for Toggl Track, Clockify, and Harvest, focused on where project properties are edited and how changes are committed. This is a documentation review, not an authenticated hands-on product test. It does not establish which interaction performs best for users.

## Documented workflows

| App | Documented editing surface | Commit behavior established by docs | Relevant distinction |
| --- | --- | --- | --- |
| Toggl Track | Open a project, then use **Edit project** in the top right; a popup edits name, color, and privacy. Advanced options contain client, dates, estimates, and financial settings. The list also exposes Edit through a three-dot menu. | The editor has a **Save** button. | Project overview and project configuration remain distinct, without requiring a separate full-page editor. |
| Clockify | Open a project and switch to **Project settings** to change name, client, color, or other settings. | Documentation says changes are immediately visible; it does not specify the exact persistence trigger for each control. | The project itself contains an editable settings surface. This is not evidence that its reporting/status view has click-to-edit metadata everywhere. |
| Harvest | Use **Projects → Actions → Edit**, which opens an edit page/form. Budget and rate configuration lives there. | Explicit **Update project** at the bottom of the page. | A distinct editing flow accommodates several related settings. |

Sources: [Toggl Track: Managing Projects](https://support.toggl.com/en-us/article/managing-projects-1lvd6h7/), [Clockify: Create projects & clients, Project name/client/color](https://clockify.me/help/projects/creating-projects), [Harvest: Budget email alerts](https://support.getharvest.com/hc/en-us/articles/4407283487629-Budget-email-alerts), [Harvest: Setting billable rates](https://support.getharvest.com/hc/en-us/articles/360048181492).

### Where the overview fits

Toggl Track describes its main project page as a place for the project dashboard, members, tasks, and alerts. Some team properties can be edited by clicking their fields, so its own interface mixes direct manipulation with a project-level editor. [Managing Projects](https://support.toggl.com/en-us/article/managing-projects-1lvd6h7/)

Harvest positions Projects as a place to monitor budgets, profits, costs, and trends. Its creation form includes client/name, dates/notes, permissions, project type, budget/rates/fees, tasks, and people. Those are substantially more interdependent settings than a name and billing flag. [Projects overview](https://support.getharvest.com/hc/en-us/articles/360048181432-Projects-overview), [Create and duplicate projects](https://support.getharvest.com/hc/en-us/articles/360048686831-Create-and-duplicate-projects)

## Recount-oriented reasoning

These are design inferences, not conclusions demonstrated by competitor behavior:

- **There is no consensus that project properties should all autosave inline.** These three products illustrate an edit popup, a settings tab, and a dedicated edit form. Removing a separate route and choosing autosave are independent decisions.
- **For Recount's current name and billable flag, a small editable section on the detail page is proportionate.** A separate screen adds a navigation step for very little additional content. Keep an explicit Save/Cancel action for the section so the commit boundary is clear.
- **Treat billing changes more deliberately than cosmetic changes.** A labeled billing control and an explicit commit help communicate intent; if future billing settings affect historical time or invoices, explain those consequences where the change is made.
- **Let a future overview earn the read-only presentation.** If time history, reports, tasks, or budgets become the page's main content, retain a compact metadata section with a local Edit action, or introduce a settings tab when the configuration volume justifies it.

## Evidence limits

Documentation describes supported paths, not every available shortcut. Clockify's “immediately visible” wording does not prove an on-blur autosave mechanism. Toggl also publishes separate Toggl 2.0 documentation; this comparison deliberately uses the explicitly named Toggl Track workflow rather than mixing product generations. No claim is made about exact route URLs, keyboard behavior, validation, failed-save recovery, or unsaved-navigation handling in these products.

No application code was changed for this investigation.
