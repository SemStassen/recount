# Shared desktop infrastructure

This area connects the application and recorder runtimes without making either depend on the other's implementation. It owns process launch and identity, local paths, recorder discovery and communication, and their shared operation contracts.

Keep code here only when both runtimes need it. It may use native facilities; browser-safe host contracts belong in [app-ui](../../../../packages/app-ui/src/host).

Start at [bootstrap.ts](bootstrap.ts) for process setup or [recorder-connection](recorder-connection) for communication. See the [desktop guide](../../README.md) for the overall runtime model.
