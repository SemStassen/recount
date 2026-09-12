# Recount

Recount records work performed by people in shared workspaces.

## Architecture

See [Module and Runtime Architecture](docs/module-and-runtime-architecture.md).

Shared interface code must not depend directly on Electron or host APIs. Host-specific capabilities are modeled as narrow browser-safe interfaces and supplied by the web and desktop composition roots. Capability operations may return environment-free Effects with recovery-relevant tagged errors.

## Development

```sh
vp run ready       # check, test, and build
vp run dev         # backend and web app
```
