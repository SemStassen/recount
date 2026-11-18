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

Explain with code first. Before you keep a comment, try a better name, a clearer structure, a better module, or a type, test or lint rule. Keep the comment only if none of these can show the decision. The hook in `.claude/hooks/flag-new-comments.ts` lists each comment you write so that you check it.

Write a comment only for:

- An outside constraint, such as "Harvest allows 100 requests each 15 seconds".
- A choice that looks wrong but is correct, such as "Desktop's CSP blocks blob workers, so draw on the main thread".
- A value that has no source in the code, such as the time zone that a test date depends on.

Do not restate a name, a signature or the next lines. Do not repeat a guide rule in each file that follows it. Put the history of a change in the commit or the pull request.

## Documentation

Change docs when asked, or when code makes existing guidance incorrect. Docs hold reasons, ownership and gotchas that the code cannot show. Do not document what code, manifests or lint messages already say. Give each fact one home and link to it:

- Guardrails: this file.
- Coding rules that lint cannot check: [code conventions](docs/guides/code-conventions.md).
- Product vocabulary: [CONTEXT.md](CONTEXT.md).
- Current ownership: [architecture](docs/architecture.md). Decisions and their reasons: [ADRs](docs/adr/README.md).
- Tasks across packages: [task guides](docs/README.md). Package entry points and caveats: package READMEs.

Add a document only when it has a reader and a question that no existing home answers. Add a scoped AGENTS.md only for different subtree instructions. Delete a plan when its work is done, and delete a note when its question is closed.

Use relative local links and run `vp run docs:check` after changes. Write in [Simplified Technical English](https://en.wikipedia.org/wiki/Simplified_Technical_English): short sentences with one idea each, active voice, simple present, one word for one meaning. Do not mention other apps or projects in code, docs or PR text.
