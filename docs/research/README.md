# Retained research

Keep research here only for an unresolved product decision, model evaluation, or integration constraint. Current vocabulary and implementation policy live in [CONTEXT.md](../../CONTEXT.md), [the architecture guide](../module-and-runtime-architecture.md), and [active ADRs](../adr/README.md). Research is not a roadmap or permission to change dependencies, domain rules, or deferred behavior.

| Note | Why retained | Still unresolved |
| --- | --- | --- |
| [Local model selection and evaluation](local-work-suggestions-2026-10.md) | Apple, conventional LLM, and decision-model evidence | Comparative accuracy, review burden, and target-hardware performance; experimental Apple implementation exists |
| [Parallel human and AI work](parallel-ai-work-and-time-accounting.md) | Human elapsed time, overlapping contexts, agent execution, and result review have different semantics | Reporting, agent connectors, and allocation policy |
| [Activities and Linear issue links](project-work-types-and-linear-issues.md) | External identity, integration cardinalities, and historical assignment rationale | Issue links, mappings, and project-specific classifications; current Activity vocabulary comes from the glossary |
| [Time-tracking and planning discovery](time-tracking-resource-planning-gripes-2026-09.md) | Customer pain and counterexamples to proposed differentiation | Target segment and product validation, not an accepted roadmap |
| [Resource-planning evidence register](resource-planning-complaints-2026-09.md) | Source-specific qualifications supporting the discovery report | Historical/adjacent-segment evidence, not prevalence or market-size estimates |
| [Pinned Screenpipe pause/history findings](screenpipe-pause-and-history.md) | Source-verified limits and alternatives for paused-history access | History separation remains deferred; the licensing pin is binding |
| [Base UI toast patterns](base-ui-toast-patterns-2026-10.md) | Official API and shipped-source findings for typed toast authoring | Simplify the toast wrapper and use a documented progress integration |
| [Toast API comparison](toast-api-comparison-2026-10.md) | Sonner, react-hot-toast, Chakra/Ark, and Base UI authoring contracts | Replace speculative metadata generics with a minimal strict Base UI hook |

The October 6 cleanup retired completed engineering comparisons, implementation plans, and duplicate calendar investigations rather than maintaining an archive beside current guides. Lasting guidance belongs in the frontend, architecture, database, and desktop guides. See [maintenance rules](../documentation.md) before adding another note.
