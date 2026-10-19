# Research

Keep only evidence for concrete unresolved questions. [The glossary](../../CONTEXT.md), [architecture](../architecture.md), and [ADRs](../adr/README.md) describe accepted rules; research proposals do not authorize implementation.

| Note | Unresolved question and evidence worth retaining |
| --- | --- |
| [Notification integration](cloudflare-invitation-evidence-2026-10.md) | Provider retry constraints and pinned Alchemy binding failure/cancellation probes to recheck before an upgrade or delivery change. |
| [Account entry routing](account-entry-routing-2026-10.md) | How public invitations, account setup, workspace setup, access guards, and return URLs should fit together; commit-pinned reference implementations. |
| [Rat Stack assessment](ratstack-assessment.md) | Whether executable architecture fences and adapter/lifetime patterns fit Recount; recent commit-pinned source comparison. |
| [Work review and planning discovery](work-review-and-planning-2026-09.md) | Which contributor/team workflows warrant product validation; qualified firsthand evidence and competitive counterexamples. |
| [Human and agent time](human-and-agent-time-2026-09.md) | How to report overlapping human involvement, independent/nested execution, and result review; source-specific timing distinctions and worked scenarios. |
| [Local model evaluation](local-work-suggestions-2026-10.md) | Classification accuracy, abstention, review burden, and target-hardware performance; model/loader constraints remain unmeasured. |
| [Screenpipe desktop cleanup](screenpipe-desktop-cleanup-2026-10.md) | Remaining calendar/notification ownership questions, Effect integration direction, and retained manual verification limits. |
| [Pinned Screenpipe history](screenpipe-pause-and-history.md) | History access while capture is stopped; inspected approved source reveals incomplete pause flags and database initialization hazards. |
| [Calendar direct manipulation](calendar-direct-manipulation-2026-10.md) | How drag creation, movement, and endpoint resizing should share UTC/geometry semantics, gesture lifetime, and authoritative mutation handoff. |

Remove a note once the question is settled or no longer relevant, preserving unique accepted guidance in its owner and repairing incoming links. Follow [documentation maintenance](../documentation.md).
