# Route data loading in project references

Inspected 2026-09-24. Primary sources are the checked-out application code at the immutable revisions below. These are concrete examples, not a claim that every route in each application follows one pattern.

## Findings

### Executor: component queries, no list loader

Revision: `9e143d99c28f4c26d9e2cb1b136658048fecd3cb`.

- The API keys route only declares its component. The page reads `useAtomValue(apiKeysAtom)`; it does not obtain the list from a loader. [Route](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/apps/cloud/src/routes/app/api-keys.tsx), [page](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/pages/api-keys.tsx#L225-L255).
- The query declares an API-key reactivity key. Create and revoke calls pass the matching write keys, with success/error toasts; those handlers do not invalidate the router. [Query](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/api/account-atoms.tsx#L20-L27), [write keys](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/api/reactivity-keys.tsx#L93), [mutation handlers](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/pages/api-keys.tsx#L238-L261).
- The page explicitly distinguishes initial/loading, failure with retry, success with no keys, and populated success. Empty data is not its universal fallback. [Rendering](https://github.com/UsefulSoftwareCo/executor/blob/9e143d99c28f4c26d9e2cb1b136658048fecd3cb/packages/react/src/pages/api-keys.tsx#L293-L325).

### Maple: selective prewarming, subscribed components

Revision: `76c4de76da51b6559cb40e7f8fb81e2171481ae0`.

- The services route calls `warmAtoms(context.effectRegistry, servicesRouteAtoms(deps))` in its loader, without awaiting data or returning a list snapshot. Its comment explains intent-hover prewarming before the route chunk loads. [Route](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/routes/services/index.tsx#L81-L94).
- The table independently subscribes to those query atoms through `useRefreshableAtomValue`; that hook wraps `useAtomValue` and subscribes atom refresh to the page refresh controls. [Table](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/components/services/services-table.tsx#L643-L675), [hook](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/hooks/use-refreshable-atom-value.ts).
- Rendering explicitly handles initial and error before success. [Result handling](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/components/services/services-table.tsx#L732-L735).
- Maple also uses a different mechanism for API-key lists: live database collections. Its mutation-sync hook preloads the collection and reconciles the server transaction ID, with a bounded best-effort wait. This is substantially more infrastructure than ordinary request/query invalidation. [API-key hooks](https://github.com/MapleTechLabs/maple/blob/76c4de76da51b6559cb40e7f8fb81e2171481ae0/apps/web/src/hooks/use-api-keys.ts).

### Hazel: preload synchronized collections, then live subscriptions

Revision: `f033d6058021f0cac6a4e461c902122eab32ed91`.

- The organization layout awaits collection preloads and returns `null`; the chat list route has no loader and reads `useLiveQuery`, including its loading flag. [Layout](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/_app/%24orgSlug/layout.tsx#L46-L78), [list](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/_app/%24orgSlug/chat/index.tsx#L26-L56).
- The individual chat loader constructs live message/reaction collections, awaits their preloads, and returns collection handles. The message list gets that handle from loader data and subscribes using `useLiveInfiniteQuery`. These are reactive handles, not loader-owned immutable list snapshots. [Loader](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/_app/%24orgSlug/chat/%24id.tsx#L31-L91), [consumer](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/chat/message-list.tsx#L335-L350).
- Channel mutations update collections optimistically, call RPC, and return the transaction ID. The channel collection is backed by Electric sync. These handlers do not use router invalidation. [Actions](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/db/actions.ts#L593-L630), [collection](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/db/collections.ts#L171-L190).
- The inspected chat list explicitly renders loading. It does not provide an explicit query-error branch in that component; do not infer that all references have uniformly complete error handling. [List component](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/_app/%24orgSlug/chat/index.tsx).

### Vendure: a reason to combine prefetch and router refresh

Revision: `cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7`.

Its detail loader calls `ensureQueryData`, checks existence, and returns a breadcrumb derived from the entity. Its detail hook uses `useSuspenseQuery`; successful updates invalidate both the query and router. Therefore router refresh has route-owned metadata to update here, beyond keeping the component query fresh. [Detail loader](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/framework/page/detail-page-route-loader.tsx), [detail hook](https://github.com/vendurehq/vendure/blob/cccf0a72ec1b88a4e00ea3cffad4d30b35aaf7e7/packages/dashboard/src/lib/framework/page/use-detail-page.ts#L304-L338). The metadata motivation is an inference from what the loader returns, not an explicit author statement.

## Recommendation for Recount — inference

Use Executor's ordinary list-page pattern as the simplest fit: components subscribe to query atoms, existing query/mutation reactivity keys own refresh, and initial/failure/success states are explicit. Remove redundant list loaders if their sole function is fetching the same data the component already reads and there is no desired navigation-blocking or hover-prefetch behavior.

Keep loaders selectively for access checks, not-found handling, route-owned metadata, or demonstrably useful prefetching. Maple and Hazel show that a loader can prepare data without owning its ongoing updates. Neither requires adopting their larger refresh-control or synchronized-database infrastructure.

Loader-only snapshots remain a valid alternative, but they deliberately move refresh responsibility into the router. Combining a reactive cache with snapshots adds coordination that these ordinary list pages need not have. A blanket policy of loader-only data or loader-plus-atom data is less appropriate than choosing loaders for a specific route requirement.
