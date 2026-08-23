# Interface auth state and router guards

## Decision

Use Better Auth's React session store directly. Do not add an application auth provider, React context, or copied atom.

`authClient.useSession()` subscribes to Better Auth's shared reactive session store. It returns `data`, `isPending`, `error`, and `refetch`. Calls from the app shell and route components share that store, so navigation does not make a new session request. [Better Auth client documentation][better-auth-client] [Better Auth React client source][better-auth-react]

TanStack Router still needs the hook result in **router context** because `beforeLoad` cannot call React hooks. Router context transports the state; it does not own the state.

## Implementation

`packages/interface/src/auth/client.ts` owns the Better Auth singleton. `packages/interface/src/lib/services/better-auth.ts` imports that singleton for imperative Effect workflows.

`packages/interface/src/main.tsx` calls the Better Auth hook and always mounts the router:

```tsx
export function App() {
  const auth = authClient.useSession();
  return <RouterProvider router={router} context={{ auth }} />;
}
```

The root route uses the same hook. It renders nothing while the initial session request is pending and throws a session error so TanStack Router's error UI handles it.

The pathless `/_app` layout reads `context.auth` in `beforeLoad`:

- pending: make no decision yet;
- error: throw the error;
- no session: redirect to login;
- session: allow the child route.

This deliberately does **not** add a readiness adapter. On an initial protected deep link, child loaders must therefore tolerate an unknown session until Better Auth settles. The current interface routes have no loaders. Add a readiness adapter only when a protected loader needs that stronger guarantee.

The backend remains the authorization boundary for every RPC and API request. A browser route guard only controls UI.

## Workspace lookup

`v1/workspace/list` returns only workspaces where the current user has a membership. `v1/workspace/get-by-id` takes a locally held workspace ID and returns that workspace only when the current user is a member. An unavailable workspace returns `WorkspaceNotFoundError` (HTTP 404), so it does not reveal whether the ID exists.

## Sources

- [TanStack Router: Authenticated Routes][tanstack-auth]
- [TanStack Router: Router Context][tanstack-context]
- [Better Auth: useSession][better-auth-session]
- [Better Auth: client][better-auth-client]
- [Better Auth React client source][better-auth-react]

[tanstack-auth]: https://tanstack.com/router/latest/docs/guide/authenticated-routes
[tanstack-context]: https://tanstack.com/router/latest/docs/guide/router-context
[better-auth-session]: https://www.better-auth.com/docs/concepts/session-management#use-session
[better-auth-client]: https://www.better-auth.com/docs/concepts/client
[better-auth-react]: https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/client/react/index.ts
