# Recount Agent Notes

Recount is pre-release with no installed users. Replace things cleanly, without backward-compatibility aliases or data migrations, unless asked.

## Commits and pull requests

- Leave changes uncommitted until the user authorizes a commit for the current work. Finished work, passing checks, or skill instructions do not grant permission.
- Use scoped Conventional Commit subjects: `type(scope): summary`, such as `refactor(calendar): name the interval proposal module`. The scope names the capability, app or tool.
- Make one pull request for each coherent change. Put related follow-ups in the same pull request.
- CI runs only the wire-contract check ([wire.yml](.github/workflows/wire.yml)) and the [Bun host](apps/core/AGENTS.md#bun-host) of the core ([core-bun.yml](.github/workflows/core-bun.yml)). Run `vp run ready` before marking a pull request ready. For native changes, also run `vp run ready:all` on macOS. State what ran in the description.
- Never skip or disable Git hooks (`--no-verify`, `git commit -n`, `LEFTHOOK=0`, `core.hooksPath`). Fix the check that failed.

## Screenpipe licensing constraint

`apps/desktop/native/screenpipe/` is Recount's own Screenpipe fork. Its base is the final MIT-licensed core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Modify, fix and extend it freely. Preserve its MIT license and attribution notices.

The next upstream commit, `81e412ff5315dd7f6e270bed1911fadb2de5dc44`, moved Screenpipe to a commercial license. Never merge, cherry-pick, copy or otherwise import official Screenpipe code from after that boundary, including newer tags and releases. Never treat its `ee/` directory as MIT. An exception needs explicit human approval and a licensing review.

## Tooling

- Use `vp` instead of raw Vite, Vitest, Oxlint or Oxfmt. Use Bun for packages.
- Run `vp check` after code changes. `vp run ready` checks documentation, JavaScript and TypeScript.
- After native changes, run the related `@recount/desktop#native:*` tasks or `vp run ready:all`. Full native checks need macOS and the macOS 26 SDK.
- Change generated code through its generator.

## Where guidance lives

Each package and app has an `AGENTS.md` with its entry points, rules and gotchas. It loads when you work in that folder. Use [CONTEXT.md](CONTEXT.md) for product terms. These guides cross package lines, so read them when the trigger applies:

- Changing code: [code conventions](docs/guides/code-conventions.md).
- Writing Effect code: `node_modules/effect/AGENTS.md`, which matches the installed Effect version. Run `vp run vendor:agent-sources` to inspect the pinned library sources in `.agent_sources/`.
- Reading or reviewing a write for the first time: [how a write works](docs/guides/how-a-write-works.md).
- Changing ownership, Commands, ports, queries, transport, execution scope or host interfaces: [architecture](docs/architecture.md) and its [ADRs](docs/adr/README.md).
- Adding infrastructure: the [vendor policy](docs/architecture.md#vendors).
- Changing time fields, day bounds or display zones: [time zones](docs/guides/time-zones.md).
- Adding tests, or changing fixtures, seeds, harnesses or runners: [test support](docs/guides/testing.md).
- Changing Workspace creation, invitations or membership: [workspace access](docs/guides/workspace-access.md).
- Changing deployment, previews, secrets or migrations: [deployment](docs/guides/deployment.md).
- Setting up a machine: [development](docs/guides/development.md).

## Testing scope

Add tests when asked, or when substantial domain logic, security, data integrity, or a nontrivial regression needs lasting coverage. For small UI, copy, styling, configuration and refactoring changes, use `vp check` and existing tests. Keep test work proportional: a small change uses the existing fixtures, infrastructure and build config.

## Review standards

Check each change against its applicable guidance before sending it. When a rule breaks repeatedly and can be checked mechanically, look for a vendor rule first (Oxlint, Ultracite, `@effect/tsgo`, StyleX) and use its options. Add an Oxlint rule in `tools/oxlint/recount/` only when none fits. Write each lint message in three parts: what failed, why it breaks, and `Fix:` with concrete code. When it replaces a vendor rule, name the gap where [effect.ts](tools/oxlint/effect.ts) or [config.ts](tools/oxlint/config.ts) turns the vendor rule off, and ask upstream to close it.

When review feedback names a pattern, search the full codebase and fix every instance in the same change. State how many instances you fixed.

Before adding a name, helper or page, search for the existing form. Use it, or replace every instance in the same change. Extract a shared part only when it names a shared concept or guards an invariant, and its users change for the same reasons ([duplication rule](docs/guides/code-conventions.md#implementation-discipline)). Every new file, helper, hook, option, test or plugin must serve a caller or failure that exists today.

Guard against failures that can happen today. For a possible race, edge case or attack, first tell the user the concrete failure, its likelihood and the cost of the guard. Add the guard after the user agrees. A second guard for a failure that another guard already prevents is speculative too.

A fix changes only what it fixes. Change an API's shape separately, with its own reason. Verify user-facing behavior in the built page or running product, including affected states outside the target state. For example, check desktop when building mobile, and closed state when building open state.

## Comments

Explain with code first. Before you keep a comment, try a better name, a clearer structure, a better module, or a type, test or lint rule. Keep the comment only if none of these can show the decision. The hook in `.claude/hooks/flag-new-comments.ts` lists each comment you write so that you check it.

Write a comment only for:

- An outside constraint, such as "Harvest allows 100 requests each 15 seconds".
- A choice that looks wrong but is correct, such as "Desktop's CSP blocks blob workers, so draw on the main thread".
- A value that has no source in the code, such as the time zone that a test date depends on.

A comment says what the name, the signature and the next lines cannot. A guide rule lives in its guide, not in each file that follows it. The history of a change goes in the commit or the pull request.

## Documentation

Change docs when asked, or when code makes existing guidance incorrect. Docs hold the reasons, ownership and gotchas that code, manifests and lint messages cannot show. Give each fact one home and link to it:

- Guardrails: this file.
- Coding rules that lint cannot check: [code conventions](docs/guides/code-conventions.md).
- Product vocabulary: [CONTEXT.md](CONTEXT.md).
- Current ownership: [architecture](docs/architecture.md). Decisions and their reasons: [ADRs](docs/adr/README.md).
- A rule for one package or folder: the `AGENTS.md` of that folder. Tasks across packages: [guides](docs/guides).

Add a document only when it has a reader and a question that no existing home answers. Put guidance for one folder in that folder's `AGENTS.md`, so it loads with the code. Keep a README only for a human entry point, such as the root. Delete a plan when its work is done, and delete a note when its question is closed.

Use relative local links and run `vp run docs:check` after changes. Write in [Simplified Technical English](https://en.wikipedia.org/wiki/Simplified_Technical_English): short sentences with one idea each, active voice, simple present, one word for one meaning. Do not mention other apps or projects in code, docs or PR text.
