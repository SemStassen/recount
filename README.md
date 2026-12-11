# Recount

Recount records the work that people do in shared Workspaces. It is not released yet.

- **Work reconstruction.** A macOS menu bar app captures on-screen activity on the device. It suggests Time Entries from that activity, and the user reviews them in a calendar. Recorded activity stays on the device.
- **Project economics.** Hourly Rates, Project Budgets, Spend and reports show what each Project costs.
- **Time tracking.** Time Entries, Projects, Clients and Activities, with imports from other tools.

## Stack

TypeScript and [Effect](https://effect.website) throughout. React and StyleX for the interface, Electron for the desktop app, Cloudflare Workers and PostgreSQL for the server, Alchemy for the infrastructure.

## Repository

| Folder | Contents |
| --- | --- |
| [`apps/web`](apps/web) | The browser app |
| [`apps/desktop`](apps/desktop) | The macOS menu bar app and its Recorder |
| [`apps/api`](apps/api), [`apps/notifications`](apps/notifications) | The Cloudflare Workers |
| [`apps/landing`](apps/landing) | The public site |
| [`packages/kernel`](packages/kernel), [`packages/domain`](packages/domain) | IDs, Commands, entities and rules. They run in the browser and on the server. |
| [`packages/runtime-server`](packages/runtime-server), [`packages/db`](packages/db) | SQL adapters, queries, authentication, the RPC edge, tables and migrations |
| [`packages/protocol`](packages/protocol) | RPC contracts between clients and the server |
| [`packages/ui`](packages/ui), [`packages/app-ui`](packages/app-ui) | The design system and the shared React app |
| [`stacks`](stacks), [`packages/deployment`](packages/deployment) | Infrastructure |

## Where to start reading

- **The write path.** Every write is a Command. [command.ts](packages/kernel/src/command.ts) declares one Command with its access, rejections and result. The [dispatcher](packages/runtime-server/src/command) runs it in a Workspace transaction and stores the response by idempotency key. [How a write works](docs/guides/how-a-write-works.md) follows one write from end to end.
- **The Recorder.** [recorder.ts](apps/desktop/src/main/recorder/recorder.ts) runs the screen capture engine as a child process. It starts and stops capture for the user's setting, sleep and screen lock, and it recovers from engine failures. Its [guide](apps/desktop/src/main/recorder/AGENTS.md) explains the rules.

## Development

Local development needs no cloud accounts. To start:

1. Install Bun, Vite+ (`vp`) and Docker.
2. Start Docker.
3. Run these commands:

```sh
bun install --frozen-lockfile
cp .env.development.example .env.development
vp run dev    # PostgreSQL, migrations, API and web
vp check      # formatting, lint, TypeScript, Effect diagnostics
vp run ready  # docs links, checks, tests, builds
```

[Development](docs/guides/development.md) covers the desktop app and the full local stack. `vp run deploy:prod` deploys production. Refer to [deployment](docs/guides/deployment.md).

## Documentation

- [Agent instructions](AGENTS.md): repository rules, and where each guide lives. Each package has its own `AGENTS.md`.
- [Glossary](CONTEXT.md): product vocabulary.
- [Architecture](docs/architecture.md): ownership and execution boundaries. [ADRs](docs/adr/README.md) record the decisions.
