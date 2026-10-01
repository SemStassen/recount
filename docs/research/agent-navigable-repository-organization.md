# Repository Organization for Coding Agents

Researched October 1, 2026 using primary documentation, repository source, and research papers. This report distinguishes tool behavior, practitioner guidance, experimental evidence, and recommendations inferred for Recount. The initial investigation changed no instructions or application code. The subsequent cleanup implements the navigation recommendations in [the task map](../index.md), [package guides](../../packages/modules/README.md), and [documentation maintenance rules](../documentation.md); the Recount observations below describe the pre-cleanup snapshot.

## Finding

There is no experimentally established universal best directory layout. The strongest practical pattern is **a small instruction entry point, a task-oriented map, discoverable module boundaries, and executable feedback**. The aim is to let an agent identify the relevant implementation, constraints, decisions, and tests without reading the whole repository. More documentation loaded into every task does not reliably improve correctness; the experiments below disagree and study context files rather than complete repository layouts.

OpenAI's February 2026 engineering account describes replacing a large instruction manual with a roughly 100-line `AGENTS.md` linking a structured repository knowledge base. Its example includes indexed design documents, product specifications, execution plans, generated references, and quality records. It reports CI checks for documentation structure and freshness, plus periodic documentation maintenance. This is a first-party experience report, not a controlled comparison of layouts. [OpenAI: Harness engineering](https://openai.com/index/harness-engineering/)

## What the evidence actually supports

| Evidence | Result | Limits |
| --- | --- | --- |
| February 2026 AGENTS.md evaluation | Across SWE-bench Lite and AGENTbench, generated context reduced success about 3% on average; developer-written context improved it about 4%. Context increased costs over 20% and encouraged additional testing/exploration. | AGENTbench has 138 instances across 12 Python repositories. This is a comparison of context-file conditions, not a test of layered navigation indexes or every current agent. The paper's abstract is more broadly negative than its detailed human-file result. [Paper, introduction and results](https://arxiv.org/html/2602.11988v1) |
| January paper, revised March 2026 | In 124 PR tasks across 10 repositories, presence of `AGENTS.md` was associated with 28.64% lower median runtime and 16.58% fewer output tokens, with comparable task-completion behavior. | Operational efficiency and task-completion behavior do not establish improved semantic correctness. [Paper abstract](https://arxiv.org/abs/2601.20404v2) |
| June 2026 probe-and-refine study | Iteratively refined guidance achieved 33.0% mean resolve rate versus 28.3% for its initial static knowledge base and 25.5% unguided, across four trials with Qwen3.5-35B-A3B and a 200-step budget. More tasks produced evaluable patches; per-patch precision stayed statistically unchanged. | Model/budget specific; tuning degraded in a cross-model experiment. This supports evaluating and refining guidance rather than assuming a generic generated file is useful. [Paper abstract](https://arxiv.org/abs/2606.20512v2) |
| July 2026 two-agent ablation | Across Claude Code and Codex, 17 tasks from 3 repositories and 288 runs, context strategy did not measurably change correctness, with equivalence bounds of 10–15 percentage points. | Small task/repository sample; a null finding within those bounds does not prove zero effect. [Paper abstract](https://arxiv.org/abs/2607.27250v1) |

**Inference:** retain instructions that prevent actual mistakes or communicate non-obvious constraints; judge navigation changes against representative tasks in this repository. These studies do not justify deleting licensing constraints, accepting architectural drift, or claiming a particular document tree is proven state of the art.

## Files and their jobs

The following is a proposed minimal division of responsibilities, not a required standard. Reuse existing equivalent documents rather than creating duplicate filenames.

| File or structure | Question it should answer | What to put elsewhere |
| --- | --- | --- |
| `README.md` | What is this project, and how do I get it running? | Detailed agent policy and internal subsystem explanations |
| Root `AGENTS.md` | Which rules and commands apply to this work, and where should I look next? | Full architecture, copied source, every historical mistake |
| `ARCHITECTURE.md` or existing architecture guide | What are the major components, entry points, dependency directions, and important invariants? | Function-level descriptions and changing file inventories |
| `docs/index.md` or a short navigation section | Given this task, which implementation, tests, guide, and decisions matter? | An exhaustive recursive directory listing |
| `CONTEXT.md` or `docs/domain.md` | What do product terms mean, and what are their ownership and lifecycle rules? | Details already encoded clearly in entities and schemas |
| Package/capability `README.md` | What does this unit own, expose, depend on, and how do I work on it? | Root policy repeated verbatim |
| Nested `AGENTS.md` | What additional instructions apply only here? | Descriptive module documentation without instructions |
| `docs/adr/NNNN-title.md` | Why did we choose this boundary or tradeoff, and is that decision still current? | A competing description of current behavior |
| Tests, schemas, manifests, generators, lint rules | What behavior and constraints can I verify mechanically? | Prose restatements of every signature or formatter setting |
| `docs/research/`, active plans, archived plans | What evidence or unfinished work led here? | Unmarked recommendations presented as accepted policy |
| Optional skills and runbooks | How do I perform a recurring, nontrivial workflow? | Instructions needed on every ordinary code edit |

The `AGENTS.md` convention separates agent instructions from the human README and permits ordinary Markdown with no required headings. It describes nested instruction files with more local guidance taking precedence. [AGENTS.md format](https://agents.md/)

For architecture documents, rust-analyzer's maintainer recommends a coarse map answering both “where does X live?” and “what does this component do?”, plus explicit invariants and cross-cutting concerns. Its actual architecture guide names entry points and useful starting APIs. This is established maintainer practice, not an agent benchmark. [Original guidance](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html), [rust-analyzer architecture source](https://github.com/rust-lang/rust-analyzer/blob/master/docs/book/src/contributing/architecture.md)

ADRs preserve context, decision, status, and consequences. Keep superseded decisions with links to replacements so future contributors can distinguish historical rationale from current policy. [Michael Nygard's original ADR proposal](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions)

## Instruction loading is tool-specific

Do not assume every tool loads the same file tree identically. A Markdown link is a navigation hint; it is not a universal automatic import.

| Tool | Current documented behavior |
| --- | --- |
| Codex | At startup, walks from project root to working directory; checks `AGENTS.override.md`, then `AGENTS.md`, then configured fallback names, taking at most one per directory. Concatenates broad-to-specific instructions, with a default combined limit of 32 KiB. Verify the actual working-directory discovery path rather than assuming all package instructions are preloaded. [Codex documentation](https://developers.openai.com/codex/guides/agents-md/) |
| Claude Code | Supports `CLAUDE.md`, scoped `.claude/rules/`, and now `AGENTS.md`. Default behavior uses AGENTS files when no CLAUDE or CLAUDE.local file exists in the working directory or ancestors; configuration can enable both. Child instruction files load when reading files there. `@path` imports load their contents and do not reduce startup context; target under 200 lines per CLAUDE file is guidance, not a universal limit. [Claude Code memory documentation](https://code.claude.com/docs/en/memory) |
| GitHub Copilot | Uses `.github/copilot-instructions.md`, path-scoped `.github/instructions/*.instructions.md` with `applyTo` globs, and agent instructions including `AGENTS.md`. Supported instruction types differ by surface. The documentation specifies nearest AGENTS precedence. [GitHub documentation](https://docs.github.com/en/copilot/how-tos/copilot-on-github/customize-copilot/add-custom-instructions/add-repository-instructions) |
| Cursor | Supports root and nested `AGENTS.md`; `.cursor/rules` adds glob scopes and activation metadata. Its guidance favors focused rules, referenced examples, and linters over copied style guides. [Cursor rules documentation](https://cursor.com/docs/rules) |

**Recommendation:** choose one canonical source for shared rules and only add tool-specific adapters where the team's actual tools require them. Verify discovery in those tools. Avoid maintaining four independent copies. Keep critical repository-wide constraints in the root; localize only genuine local differences. Treat line-count targets as attention budgets, not magic thresholds.

Skills provide another form of progressive disclosure: the Agent Skills specification separates startup name/description metadata, activated `SKILL.md` instructions, and resources read as needed. Scripts, references, and assets can accompany a workflow. Use skills for procedures such as migrations or release work, rather than adding those steps to every coding task. Installation and discovery paths remain tool-specific. [Agent Skills specification](https://agentskills.io/specification)

## Structural patterns that make the code itself navigable

These recommendations are an engineering synthesis; neither `feature-first` nor `layer-first` organization has been established as universally optimal for agents.

1. **Consistent domain names across layers.** A capability's entity, transport, runtime, UI, and tests should be findable with a common term. Document unavoidable naming differences and legacy terms. Avoid generic directories such as `misc` becoming the only clue to ownership.
2. **Cohesive modules with deliberate public entry points.** A reader should be able to find the supported API before inspecting implementation. Package `exports` restrict package-specifier subpaths; they do not prevent all filesystem imports. Enforce additional source-level boundaries when needed. [Node package entry points](https://nodejs.org/api/packages.html#package-entry-points)
3. **Feature ownership within meaningful runtime boundaries.** A feature may span browser-safe contracts, domain logic, server adapters, and UI. A task map should connect those locations without erasing why they are separate.
4. **Tests discoverable by behavior.** Show where an isolated test, capability integration test, and end-to-end workflow test live. Link a useful example and the actual command. Tests are valuable executable examples, but passing tests are only evidence for the behavior they check.
5. **Rules enforced by tools.** Use schemas, types, import constraints, and tests for invariants that machines can check. For example, Nx documents tag-based dependency restrictions and import linting. This illustrates the pattern; it is not a recommendation to migrate Recount to Nx. [Nx boundary enforcement](https://nx.dev/docs/features/enforce-module-boundaries)
6. **Actionable failures.** A check should name the invalid dependency or behavior and suggest the valid route. An agent benefits from an immediate, precise correction loop.

An illustrative layout keeps navigation shallow:

```text
README.md
AGENTS.md                    # Small mandatory rules + routing
CONTEXT.md                   # Existing domain vocabulary
docs/
  index.md                   # Task → module/test/decision map
  module-and-runtime-architecture.md
  adr/
  research/                  # Evidence, dated and non-normative
  plans/                     # Optional; only for work needing durable state
packages/<unit>/
  README.md                  # Local map where ownership is non-obvious
  AGENTS.md                  # Optional local instruction differences
  src/
  tests/                     # Follow this repo's existing test-scope rule
```

Do not create every directory preemptively. A small package with an obvious entry point may need no README; a second instruction file without distinct local rules adds maintenance and ambiguity.

## A compact module README template

This template is proposed for complex units, not a new mandatory convention:

```markdown
# <Capability or package>

Purpose: <one sentence connecting behavior to the product>. Owns: <entities, behavior, adapters, or UI that belong here>. Other owners: <nearby responsibilities and where they live>.

## Entry points

- <public path/symbol>: <consumer and supported use>
- <composition path/symbol>: <runtime assembly, if applicable>

## Boundaries

Depends on: <allowed upstream modules>. Invariants: <non-obvious constraints, with links to enforcement>.

## Working here

- Example: <canonical implementation and useful behavioral test>
- Validation: <verified commands and required environment>
- Related implementation: <transport/runtime/UI locations>
- Decisions: <current relevant ADRs>
```

The valuable fields explain ownership, starting points, and the relevant constraints. Do not hand-maintain every export, dependency version, or file name when a manifest or generated listing can answer the question.

## Keeping the map trustworthy

**Proposed practice:** separate current guides from dated evidence and historical plans. Update a guide when a change invalidates its ownership or workflow description; mark research conclusions superseded when adopted policy differs. Use ownership and verification metadata on substantial guides if someone will actually maintain it. A date alone does not prove freshness.

Start with cheap mechanical checks: links and paths resolve, referenced commands exist, generated documents reproduce without a diff, and declared import constraints hold. Semantic freshness needs code review or targeted checks; a valid link can still describe wrong behavior. Promote repeated, machine-checkable review feedback into existing validation. Generate high-churn inventories such as schemas or public API listings instead of copying them into prose.

Use stable paths for module-level documents and stable symbols plus search hints for code likely to move. There is a genuine tradeoff: direct links are convenient, while the architecture-document guidance explicitly warns that fine-grained links rot. Choose a small number of useful links and check them, rather than forbidding links or maintaining an atlas. [Architecture-document guidance](https://matklad.github.io/2021/02/06/ARCHITECTURE.md.html)

To assess whether navigation actually helps, try several representative tasks from fresh sessions: locating a domain rule, finding a transport-to-runtime flow, locating its behavioral tests, and identifying the required generator. Record wrong starting locations, missed constraints, search effort, and successful verified changes. Compare with and without the proposed map. This is a suggested local evaluation, not a published benchmark result.

## Recount-specific application

Recount already has most of the foundation: concise root instructions, a [README](../../README.md), [domain vocabulary](../../CONTEXT.md), an [architecture guide](../module-and-runtime-architecture.md), ADRs, and a substantial research archive. The next likely improvement is routing readers through these assets, rather than redesigning the package architecture. [Root instructions](../../AGENTS.md), [current architecture decisions](../adr/0007-separate-capture-intent-from-history-availability.md)

Priority recommendations, not edits made by this report:

1. Link `CONTEXT.md` from the root navigation and make the architecture's decision list include ADR-0007. At inspection time, that list ended at ADR-0006.
2. Add a short task-oriented index that routes domain terminology, architectural changes, UI/StyleX work, database schema work, and capture/Screenpipe work to their existing guides and local instructions. Mark research as evidence rather than policy.
3. Add local READMEs where responsibility is genuinely difficult to infer, especially `modules`, `runtime-server`, `protocol`, and `interface`. Explain the audience of `index.ts` versus `composition.ts` rather than restating directory contents. [Current entry-point guidance](../module-and-runtime-architecture.md#entry-points)
4. Preserve `vp` command conventions, generated-route rules, test-scope conventions, and the Screenpipe licensing boundary in their authoritative instructions. Documentation work must not broaden the pinned Screenpipe revision.

For example, a time-tracking task could be routed through this verified current map:

| Need | Starting location |
| --- | --- |
| Capability behavior, entities, commands, and policy | [Time-tracking module](../../packages/modules/src/time-tracking/index.ts), [policy](../../packages/modules/src/time-tracking/policy.ts) |
| Persistence adapter and caller-facing reads | [Repository adapter](../../packages/runtime-server/src/modules/time-tracking/time-entry-repository.ts), [queries](../../packages/runtime-server/src/modules/time-tracking/time-tracking-queries.ts) |
| Wire contract | [Time-tracking RPC contract](../../packages/protocol/src/rpc/v1/time-tracking.ts) |
| Shared UI and browser state | [Form](../../packages/interface/src/features/time-tracking/create-time-entry-form.tsx), [atoms](../../packages/interface/src/atoms/time-tracking.ts) |
| Authority and execution scope | [Workspace composition](../../packages/runtime-server/src/workspace-execution-layer.ts), [ADR-0005](../adr/0005-request-scoped-workspace-execution.md) |
| Architectural rules before changing boundaries | [Architecture guide](../module-and-runtime-architecture.md), [ADR-0002](../adr/0002-command-side-repositories-and-runtime-owned-reads.md), [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md) |

The existing source still uses `time-entry` paths while root instructions distinguish the capability `TimeTracking` from persisted `TimeRecord`. A useful map can explain such differences without pretending they have already been migrated. The root's exact test and tooling rules remain authoritative. [Root instructions](../../AGENTS.md), [module source](../../packages/modules/src/time-tracking/time-entry/time-entry.ts)
