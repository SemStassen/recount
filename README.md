# Vite+ Monorepo Starter

A starter for creating a Vite+ monorepo.

## Architecture

- [Module and Runtime Architecture](docs/module-and-runtime-architecture.md) — short guide to capability modules and the optimistic-client/authoritative-server split.
- [Shared Domain Modules and Optimistic Runtimes](docs/shared-core-architecture.md) — detailed architecture decision record.

## Development

- Check everything is ready:

```bash
vp run ready
```

- Run the tests:

```bash
vp run -r test
```

- Build the monorepo:

```bash
vp run -r build
```

- Start the backend and interface development servers:

```bash
vp run dev
```
