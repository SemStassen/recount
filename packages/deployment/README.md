# @recount/deployment

Infrastructure declarations for the [Alchemy stack](../../alchemy.run.ts): domains, databases, file storage, email, preview access and the preview seed. Workers import declarations from here. Only the stack root imports providers, such as the [preview database provider](src/preview-database-provider.ts). This keeps migration and seed code out of Worker bundles. For operation, refer to the [deployment guide](../../docs/guides/deployment.md).
