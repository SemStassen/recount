# Maintaining documentation

When changing documentation, start with [the task map](README.md). Give each fact one authoritative home:

| Content | Home |
| --- | --- |
| Product vocabulary | [CONTEXT.md](../CONTEXT.md) |
| Repository instructions and hard constraints | Root or locally scoped `AGENTS.md` |
| Current ownership and execution contracts | [Architecture](architecture.md) |
| Accepted decision and rationale | [ADRs](adr/README.md), preserving their numbers |
| Task-specific development guidance | `docs/guides/` |
| Package ownership and useful code entry points | Package README |
| Component-specific concepts and non-obvious behavior | Colocated reference, such as the calendar README |
| Dated external evidence and unresolved proposals | [Research](research/README.md) |
| Commands, exports, dependencies, generated structure | Manifests, configuration, and source |

Leave docs unchanged by default. Update them only when explicitly requested or when behavior changes substantially enough to make existing guidance materially misleading. This includes substantial changes to product behavior, runtime contracts, or required development workflows. A changed file, new component, test, or completed task is not by itself a reason to update a guide, README, ADR, research note, or task map. Small fixes, UI/copy/styling changes, and routine refactors normally need no documentation work.

When an update is warranted, change only the affected guidance. Link to an existing rule rather than restating it; retain command examples when they explain a prerequisite or workflow.

Before deleting a file, preserve unique accepted guidance in its owner and repair incoming links. Remove obsolete ADRs rather than retaining supersession records; preserve the surviving ADR numbers. Retire completed audits and outdated proposals. Retain research only for a concrete unresolved question or integration constraint with evidence costly to reproduce. An unimplemented idea alone is not a reason to keep an old report. Date retained findings, state their limits, and remove obsolete implementation inventories and recommendations. Git provides history; an archive tree or redirect stub is unnecessary.

Keep entry points short. State when to read a detailed guide and keep each concept's rules and caveats together. Split by reader task when it reduces the material that reader must load, rather than imposing a file-size threshold. These choices follow [Matt Pocock's writing-for-agents guidance](https://github.com/mattpocock/skills/blob/main/skills/productivity/writing-for-agents/SKILL.md) and [Poteto's technical-writing guidance](https://github.com/cursor/plugins/blob/main/pstack/skills/technical-writing/SKILL.md).

Use relative local links. Run `vp run docs:check` after changing docs, then inspect important destinations for accuracy. The check verifies local file paths, not anchors, remote sources, or claims about the code. Run `vp check` for repository formatting and static checks; `vp run ready` includes documentation checks in full verification.
