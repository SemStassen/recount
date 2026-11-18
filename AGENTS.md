# Recount Agent Notes

Recount is pre-release with no installed users. Replace things cleanly, without backward-compatibility aliases or data migrations, unless asked.

## Commits and pull requests

- Leave changes uncommitted until the user authorizes a commit for the current work. Finished work, passing checks, or skill instructions do not grant permission.
- Use scoped Conventional Commit subjects: `type(scope): summary`, such as `refactor(calendar): name the interval proposal module`. The scope names the capability, app or tool.
- Make one pull request for each coherent change. Put related follow-ups in the same pull request.
- There is no CI verification gate. Run `vp run ready` before marking a pull request ready. For native changes, also run `vp run ready:all` on macOS. State what ran in the description.

## Screenpipe licensing constraint

`apps/desktop/native/screenpipe/` is Recount's own Screenpipe fork. Its base is the final MIT-licensed core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Modify, fix and extend it freely. Preserve its MIT license and attribution notices.

The next upstream commit, `81e412ff5315dd7f6e270bed1911fadb2de5dc44`, moved Screenpipe to a commercial license. Never merge, cherry-pick, copy or otherwise import official Screenpipe code from after that boundary, including newer tags and releases. Never treat its `ee/` directory as MIT. An exception needs explicit human approval and a licensing review.

## Tooling

- Use `vp` instead of raw Vite, Vitest, Oxlint or Oxfmt. Use Bun for packages.
- Run `vp check` after code changes. `vp run ready` checks documentation, JavaScript and TypeScript.
- After native changes, run the related `@recount/desktop#native:*` tasks or `vp run ready:all`. Full native checks need macOS and the macOS 26 SDK.
- Keep generated code generator-owned. After route changes, run `vp run @recount/app-ui#generate-routes` for `packages/app-ui/src/routeTree.gen.ts`.

## Required reading

Start with the [task map](docs/README.md). Use [CONTEXT.md](CONTEXT.md) for product terms.

- Before changing code, read [code conventions](docs/guides/code-conventions.md).
- Before writing Effect code, read `node_modules/effect/AGENTS.md`. It matches the installed Effect version.
- Before changing ownership, Commands, ports, queries, transport, execution scope or host interfaces, read [architecture](docs/architecture.md) and its linked ADRs.
- Before building infrastructure, read the [vendor policy](docs/architecture.md#vendors).
- Before changing forms, query state, routes or UI composition, read [frontend](docs/guides/frontend.md).
- Before changing styling, read [StyleX](docs/guides/stylex.md).
- Before changing time fields, day bounds or display zones, read [time zones](docs/guides/time-zones.md).
- Before adding tests or changing fixtures, seeds, harnesses or runner behavior, read [test support](docs/guides/testing.md).
- Before changing database tables or constraints, read the [schema rules](packages/db/src/schema/AGENTS.md).
- Before changing native builds or verification, read the [native build guide](apps/desktop/scripts/screenpipe/README.md).
- For local setup, read [development](docs/guides/development.md).

## Testing scope

Add tests when asked, or when substantial domain logic, security, data integrity, or a nontrivial regression needs lasting coverage. For small UI, copy, styling, configuration and refactoring changes, use `vp check` and existing tests. Keep test work proportional. Do not add fixtures, infrastructure or build config just to test a small change.

## Review standards

Check each change against its applicable guidance before sending it. When a rule breaks repeatedly and can be checked mechanically, add an Oxlint rule in `tools/oxlint/recount/`. Do not add a lint rule for a one-off mistake.

When review feedback names a pattern, search the full codebase and fix every instance in the same change. State how many instances you fixed.

Before adding a name, helper or page, search for the existing form. Use it, or replace every instance in the same change. Extract a shared part only when it names a shared concept or guards an invariant, and its users change for the same reasons ([duplication rule](docs/guides/code-conventions.md#implementation-discipline)). Every new file, helper, hook, option, test or plugin must serve a caller or failure that exists today.

Do not add complexity for a speculative race, edge case or attack. First tell the user the concrete failure, its likelihood and the cost of the guard. Add the guard only after the user agrees. A second guard for a failure that another guard already prevents is speculative too.

A fix changes only what it fixes. Change an API's shape separately, with its own reason. Verify user-facing behavior in the built page or running product, including affected states outside the target state. For example, check desktop when building mobile, and closed state when building open state.

## Comments

Explain with code first. Write a comment only when a reader cannot see a decision from the surrounding code. Each time you add a comment, try to make the comment unnecessary:

1. Rename the variable, function, type or file so that the name says it.
2. Change the structure. For example, extract a named function, split a branch, or move a check to where the decision is made.
3. Move the code to the module or path that owns the concept, so its location says it.
4. Make the type or a test or lint rule enforce it.
5. Delete the comment if one of these steps works. Keep it only if none of them can show the decision.

Before you hand off work, read each comment that you added again with these steps.

Write a comment for:

- An outside constraint, such as "Harvest allows 100 requests each 15 seconds".
- A choice that looks wrong but is correct, such as "Desktop's CSP blocks blob workers, so draw on the main thread".
- A value that has no source in the code, such as a time zone that a test date depends on.
- An empty block that lint requires you to explain, such as a `catch` that ignores an expected failure.

Do not write a comment that:

- Restates a name, a signature or a type, such as `/** Sets or removes the Hourly Rate. */` on `SetHourlyRateCommand`.
- Tells what the next lines do or what a name already says, such as "Shared entry point for running Effects" on `appRuntime`.
- Repeats a rule from a guide or an ADR in each file that follows it. Link the guide from one place if a reader needs it.
- Describes the change, the review or the history. That text goes in the commit or the pull request.

A Claude Code hook in `.claude/hooks/flag-new-comments.ts` lists each comment that an agent writes, so that the agent checks it.

## Documentation

Change docs when asked, or when code makes existing guidance incorrect. Then edit only the affected guidance. Docs explain ownership, reasons and gotchas. Manifests and source own command catalogs, exports and file lists. Give each fact one canonical home. Link to it from other places:

- Global guardrails and documentation policy: this file.
- Detailed coding policy: [code conventions](docs/guides/code-conventions.md).
- Product vocabulary: [CONTEXT.md](CONTEXT.md).
- Current ownership: [architecture](docs/architecture.md).
- Decisions and supersession: [ADRs](docs/adr/README.md).
- Cross-package procedures: [task guides](docs/README.md).
- Package entry points and local caveats: package READMEs.
- Complex module invariants: selected local READMEs.

Before adding a document, identify its reader, question, canonical owner and navigation link. Add scoped AGENTS files only for different subtree instructions. Do not copy parent rules or add parallel tool-specific instruction bodies. Split long documents by a real task or ownership boundary, not a line limit.

Keep active plans in an issue or PR unless the work needs a repository file. Remove completed implementation plans. Research notes state their question, evidence date, conclusion and review trigger. Promote accepted conclusions to their canonical owner. Retain research only while its evidence serves a live question. Remove unused notes instead of creating a catch-all archive. Product-description audits state their code revision and evidence. Treat them as historical unless someone owns continued maintenance. Mark generated documentation with its source and regeneration command.

Use relative local links. Run `vp run docs:check` after documentation changes. It checks local paths and ADR index coverage, not heading anchors.

Write docs, comments and PR text in [Simplified Technical English](https://en.wikipedia.org/wiki/Simplified_Technical_English):

- Use up to 20 words per instruction and 25 per description. Put one idea in each sentence.
- Use active voice and simple present tense. Write rules as instructions.
- Use one word for one meaning. Preserve code names and glossary terms.
- Prefer simple verbs, such as “send” and “read again”.
- Use numbered lists for steps and bullets for conditions or options. Do not join clauses with semicolons.
- Write the reason, not a comparison with another product. Do not mention other apps or projects in code, docs or PR text.
