# Documentation maintenance

Use [the task map](index.md) as the entry point. Give each fact one authoritative home:

- `CONTEXT.md` defines product terms without implementation details.
- The architecture guide defines current ownership, execution, and the intended future seam.
- ADRs explain accepted architectural decisions and their tradeoffs.
- Package READMEs name useful entry points, examples, and validation; manifests own the complete command and export lists.
- Root and nested `AGENTS.md` files carry instructions. Add a nested file only for distinct local rules.
- Research preserves dated external evidence and unresolved proposals. Accepted behavior belongs in current guides and code.

Update documentation when explicitly requested or when a meaningful change to architecture, public behavior, setup, or development workflows makes existing guidance misleading. Small UI changes, styling, local components, tests, and routine refactors do not require documentation updates. Adding a component or file alone is not a reason to expand a guide or the task map. When an update is warranted, change only the affected guidance; update the task map only when its navigation is materially outdated.

Describe what exists separately from what is deferred. In particular, preserve ADR-0003's intended client/server seam without describing a client runtime as implemented.

Prefer a few stable entry points over a file-by-file inventory. Link local files relative to the document so links work in other checkouts. `vp run docs:check` verifies local Markdown link destinations in the maintained docs and repository READMEs/instructions; it does not verify remote sources, anchors, or semantic accuracy. `vp run ready` includes this check.

Before retiring a document, move any unique accepted guidance into its authoritative home and repair incoming links. Remove superseded ADRs only after their replacement carries the still-applicable constraints. Preserve ADR numbers. Git provides historical recovery; a second archive tree is unnecessary.

Keep research while it informs an unresolved decision or contains source findings costly to reproduce. Retire completed task audits, obsolete recommendations, and duplicate investigations once their useful guidance is represented in current docs. New research should state its date, question, primary sources, limits, and whether conclusions are proposals. [Research index](research/README.md) records why retained notes remain useful.
