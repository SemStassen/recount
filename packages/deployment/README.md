# @recount/deployment

Infrastructure declarations for the [Alchemy stack](../../alchemy.run.ts): domains, databases, email, preview access and the preview seed. Workers import declarations from here, so providers such as the [preview database provider](src/preview-database-provider.ts) are imported only by the stack root; that keeps migration and seed code out of Worker bundles. Operating it: [deployment guide](../../docs/guides/deployment.md).
