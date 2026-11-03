---
name: product-description
description: Write an outside-in behavior specification from code and tests, create verification checklists, and collect suspected defects. Use to start, resume, or extend a feature-by-feature product description.
---

# Product description

Describe what the user sees, does, and experiences, including interrupted interactions.
Draft from code and tests. Check claims against the running product. Collect suspected defects separately.

## Recount setup

Only the skill is installed. Choose the product surface and output directory when the user requests a description.
For an existing description, read its README, goal, and glossary before continuing.

Follow the repository's `AGENTS.md`. These rules override instructions in the imported templates:

- Write documentation inside the existing repository. Treat application code as read-only during description work.
- Leave changes uncommitted until the user authorizes a commit for the current work.
- Use [CONTEXT.md](../../../CONTEXT.md) for product vocabulary. The description glossary owns only interaction terms.
- Use relative source paths. Do not create a nested Git repository.
- Use the repository's writing rules. Completeness matters more than document length.
- Stop at the requested phase. A setup request does not authorize drafting the complete description.

## References

Read references when their phase needs them. Local rules above override their generic repository and commit instructions.

| Reference | Read when |
| --- | --- |
| [Product kinds](references/product-kinds.md) | Choosing interaction phases, variants, interrupts, and cross-cutting concerns. |
| [README template](references/README-template.md) | Starting or revising the scope and coverage plan. |
| [Goal template](references/goal-template.md) | Establishing the drafting instructions. |
| [Glossary guide](references/glossary-guide.md) | Defining interaction terms. |
| [Document template](references/document-template.md) | Drafting a feature. |
| [Verification template](references/verification-template.md) | Creating checklists or running a pass. |
| [Bug triage template](references/bug-triage-template.md) | Collecting and deduplicating suspected defects. |

## Phase 0: scope

1. Establish the product surface, default role, configuration, source revision, run instructions, exclusions, and output directory.
2. Ask only for facts that the conversation and repository do not establish.
3. Read the product-kinds reference. Choose the interaction's five phases, variant rows, interrupt rows, and cross-cutting concern order.
4. Find the relevant UI, interaction state, domain rules, tests, and defaults.
5. Record scope decisions and source locations in the description README.

Complete this phase when each scope decision has an answer or an explicit open question.

## Phase 1: scaffold

1. Adapt the README template. Separate files that exist from planned feature documents.
2. Add the glossary, goal, and a local `AGENTS.md` entry point.
3. Add the verification protocol and an empty triage register. Do not invent claims or defects.
4. Keep the coverage plan aligned with the chosen surface. Mark unwritten documents `not started`.

Complete this phase when another session can find the sources and start the pilot without guessing the scope.

## Phase 2: pilot, foundations, hardest area

1. Write one small feature on the full eight-section document template.
2. Cover every phase, variant, interrupt, and cross-cutting concern. Record unknown behavior instead of guessing.
3. Write the foundations that own shared behavior. Link to them rather than repeating their rules.
4. Read the hardest area's complete interaction flow before dividing it into documents.
5. Write that area in sequence. Make each document's ownership clear.

Use the pilot as the exemplar. Complete this phase when shared vocabulary and interaction boundaries agree.

## Phase 3: remaining features

Draft the remaining coverage rows. Delegate independent documents only if the user requests parallel agent work.
Review each result against the pilot, glossary, foundations, and fixed interaction tables.
Mark a document `drafted` only after the complete template is covered.

## Phase 4: consistency

1. Check terminology, shared ownership, verification footers, and agreement between related features.
2. Check every variant and interrupt row, including rows with no effect.
3. Update the structure and coverage plan when documents split or merge.
4. Run `vp run docs:check` and `python3 .opencode/skills/product-description/references/check-links.py <description-directory>`.

Complete this phase when links resolve and every behavior has one authoritative description.

## Phase 5: verification

Create one checklist per feature cluster. Give each observable claim a stable ID, priority, setup, steps, expected result, and result.
Use P1 for shared rules and suspected defects, P2 for ordinary claims, and P3 for cosmetic or timing details.
Leave results unset until a pass runs. Record `pass`, `fail`, or `blocked` with the revision and test conditions.
Record the limits of scripted passes. Mark `verified` only after required live checks finish under the description's protocol.

## Phase 6: triage

Read all open questions. Separate unknown behavior from suspected defects and merge defects by root cause.
For each defect, record reproduction steps, actual and expected behavior, code evidence, severity, and the decision needed.
Preserve checklist and triage IDs after use. File external issues only when the user asks and confirms the target.

## Resume

Read the description's README, goal, glossary, and pilot if it exists.
Compare its source revision with the current checkout. Resolve drift explicitly before adding claims.
Update the coverage plan before adding a feature. Update its checklist and triage entries when a verification pass changes a claim.

## Evidence

Describe experience rather than implementation. Put necessary mechanisms in `> Technical note:` blocks.
Use one user-visible Mermaid state diagram per interaction.
End feature documents with `Open questions and verification`.
State `Source reviewed at Recount commit` with the revision for code-derived drafts.
Add live verification evidence separately. A source review never proves that a browser interaction passed.
