# Retained research

These notes preserve dated evidence and unresolved proposals. [CONTEXT.md](../../CONTEXT.md), [the architecture guide](../module-and-runtime-architecture.md), and [active ADRs](../adr/README.md) define current vocabulary and implementation policy. A research recommendation alone does not authorize a dependency upgrade, domain change, or deferred runtime.

| Note | Why retained | Status |
| --- | --- | --- |
| [Local work suggestions](local-work-suggestions-2026-10.md) | Product interview and primary-source evidence for local decision models versus conventional LLMs | Interview in progress; no model or implementation approved |
| [Electron window security](electron-window-security.md) | Official guidance and real desktop-app examples for navigation, dev origins, external links, and permissions | Dated comparison; recommendations are not a full security audit |
| [Tauri app code organization](tauri-app-code-organization-2026-10.md) | Source examples for desktop window ownership, platform interfaces, IPC grouping, and module size | Dated comparative research; suggestions are not adopted policy |
| [Parallel human and AI work](parallel-ai-work-and-time-accounting.md) | Human elapsed time, overlapping contexts, agent execution, and result review have different semantics | Product proposal; reporting, agent connectors, and allocation rules remain undecided/unimplemented |
| [Activities and Linear issue links](project-work-types-and-linear-issues.md) | Integration cardinalities, source identity, and historical assignment rationale | Dated proposal; the glossary defines current Activity vocabulary. The parallel-AI follow-up revisits overlap totals and multiplicity |
| [Time-tracking and planning gripes](time-tracking-resource-planning-gripes-2026-09.md) | Evidence for product discovery and counterexamples to proposed differentiation | Discovery evidence; not a roadmap or validated market-size claim |
| [Resource-planning evidence register](resource-planning-complaints-2026-09.md) | Source-specific qualifications behind the broader discovery report | Supporting evidence, including historical/adjacent-segment cases |
| [API constraint evolution](api-constraint-evolution.md) | Compatibility questions around changing constraints and representing historical entities | Design options, not an adopted migration policy |
| [Pinned Screenpipe pause/history findings](screenpipe-pause-and-history.md) | Source-verified limitations and candidates for future history access while paused | History separation remains deferred; the licensing pin is binding |
| [Agent-navigable repository organization](agent-navigable-repository-organization.md) | Primary-source guidance and mixed empirical evidence behind this cleanup | Research retained; current maintenance policy lives in [documentation.md](../documentation.md) |

The October 1, 2026 cleanup retired completed implementation audits and obsolete alternatives. Their lasting guidance now lives in the architecture and frontend guides, package READMEs, time-zone guide, and desktop guide. Historical investigations remain recoverable in Git. Follow [maintenance rules](../documentation.md) before adding or retiring another note.
