# Interface auth state and route guards

## Recommendation

Use Better Auth's React session store as the one auth atom. Do not copy the
session into an Effect Atom or another React state store. Derive a small,
discriminated `AuthState` from `authClient.useSession()` once at the top of the
application, pass it through TanStack Router context, and protect all app
routes with one pathless `_app` route.

This gives one session request while the app starts. Route guards only read the
in-memory state, so navigation and route preloading do not call `getSession`.

Better Auth already owns a shared reactive session atom. Its React client
subscribes to that atom; its session atom fetches on mount and refreshes after
session-changing endpoints. The email OTP plugin marks its sign-in endpoint as
session-changing. [Better Auth React client source][better-auth-react-source]
[Better Auth session atom source][better-auth-session-atom]
[Email OTP client source][better-auth-email-otp-source]

## Proposed files

### 1. Export the React Better Auth client

Change `packages/interface/src/lib/services/better-auth.ts` to create and
export a singleton from `better-auth/react`, rather than `better-auth/client`.
Keep the existing Effect service only for imperative auth calls if it remains
useful, but make it wrap this same exported client. React code must call the
hook directly; hooks cannot be called through an Effect service.

```ts
import { createAuthClient } from "better-auth/react";
import { emailOTPClient } from "better-auth/client/plugins";

export const authClient = createAuthClient({
  baseURL: env.VITE_SERVER_URL,
  plugins: [emailOTPClient()],
  sessionOptions: {
    refetchInterval: 0,
    // Leave true to validate a session when the user returns to the tab.
    // Set false only if avoiding this extra validation is more important.
    refetchOnWindowFocus: true,
    refetchWhenOffline: false,
  },
});
```

`useSession()` returns `data`, `isPending`, `isRefetching`, `error`, and
`refetch`. The documented default polling interval is zero; the default is to
refetch when the window regains focus. Neither behavior runs on navigation.
[Better Auth client documentation][better-auth-client-docs]
[Better Auth session refresh source][better-auth-session-refresh]

### 2. Define a router-safe auth state

Add `packages/interface/src/auth/auth-state.ts` (or a similarly named local
module). Keep server session data opaque: the client is only a UI guard, not an
authorization boundary.

```tsx
import { authClient } from "#/lib/services/better-auth.ts";

export type AuthState =
  | { readonly status: "pending" }
  | { readonly status: "anonymous" }
  | { readonly status: "authenticated"; readonly session: typeof authClient.$Infer.Session }
  | { readonly status: "error"; readonly error: Error };

export function useAuth(): AuthState {
  const { data, error, isPending } = authClient.useSession();

  if (isPending) return { status: "pending" };
  if (error) return { status: "error", error };
  if (data) return { status: "authenticated", session: data };
  return { status: "anonymous" };
}
```

The exact error type should be inferred from `useSession`, rather than forced
to `Error`, if Better Auth's fetch error is not assignable to `Error` in this
version.

This is intentionally derived state. It does not put session data in
`localStorage`, and it does not infer a session from a cookie. The initial
request remains the authority for the browser. The backend must continue to
authorize every RPC and API request.

### 3. Type and provide router context only after bootstrap

In `packages/interface/src/routes/__root.tsx`, use
`createRootRouteWithContext<{ auth: AuthState }>()`. In
`packages/interface/src/main.tsx`, give `createRouter` an initial placeholder:

```tsx
context: { auth: undefined! },
```

Then replace the direct provider with a bootstrap component:

```tsx
function App() {
  const auth = useAuth();

  if (auth.status === "pending") return <AppBootScreen />;
  if (auth.status === "error") return <AuthUnavailable onRetry={/* refetch */} />;

  return <AuthRouterProvider auth={auth} />;
}

function AuthRouterProvider({ auth }: { readonly auth: Exclude<AuthState,
  { status: "pending" } | { status: "error" }> }) {
  return <RouterProvider router={router} context={{ auth }} />;
}
```

The production version should retain the hook's `refetch` function in the
state returned by `useAuth`, or return it separately, so `AuthUnavailable` can
retry. Do **not** treat a failed initial session request as anonymous and send
the user to login. That hides an outage as an authentication failure.

The bootstrap gate is important. `beforeLoad` runs during navigation and
preloading. If the router is mounted while the session is pending, a guard must
either let child loaders run without a known user or treat the pending state as
anonymous. Waiting before the first `<RouterProvider>` gives every guard a
settled state without a per-route request.

TanStack Router requires hook-derived state to be passed from a component that
wraps `RouterProvider`; it must not be called inside `beforeLoad`. Its example
uses the same context pattern. [Authenticated routes guide][tanstack-auth-guide]
[Router context guide][tanstack-router-context-guide]

When a sign-in or sign-out changes the state while the router is mounted, call
`router.invalidate()` from an effect that observes a meaningful auth change
(e.g. `status` or authenticated session ID). This recomputes current route
contexts and guards. TanStack Router documents invalidation for changing
context state. [Router context invalidation][tanstack-router-context-guide]

### 4. Add one pathless protected layout

Add `packages/interface/src/routes/_app/route.tsx`, then run
`vp run @recount/interface#generate-routes`. Existing `_app` descendants will
become its children without changing their URLs.

```tsx
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_app")({
  beforeLoad: ({ context, location }) => {
    if (context.auth.status !== "authenticated") {
      throw redirect({
        to: "/login",
        search: { redirect: location.href },
      });
    }
  },
});
```

Give `/_auth/login` a `validateSearch` implementation for `redirect` and
accept only a same-origin, application-relative path before returning to it.
After OTP login succeeds, wait for the Better Auth session state to become
`authenticated`, then navigate to that validated path or the normal first
app/onboarding route. Do not redirect based on an unvalidated external URL.

`beforeLoad` runs before child route loading and a thrown redirect prevents
children from loading. A pathless layout therefore protects the whole `_app`
tree in one place. [TanStack authenticated routes guide][tanstack-auth-guide]

## Resulting request and state flow

1. `App` mounts and subscribes to Better Auth's singleton session atom.
2. Better Auth makes one `get-session` request. The app shows a boot screen.
3. The router mounts only after the result is authenticated or anonymous.
4. `/_app`'s `beforeLoad` reads `context.auth`; navigation and preload do not
   fetch the session.
5. OTP sign-in and sign-out signal Better Auth's session atom. It refetches,
   React rerenders, and router invalidation rechecks guards.
6. RPC middleware remains the real authentication and authorization check.

## Verification

- Open a protected deep link while signed out: one startup session request,
  then a login redirect with an internal return URL.
- Open the same link while signed in: one startup session request, then the
  protected route. Navigate between `_app` routes and inspect the network tab:
  no session requests.
- Complete email OTP login: the session state updates and the validated return
  path opens.
- Sign out while on an `_app` route: router invalidation redirects to login.
- Block the session endpoint: show retry/error UI; do not silently redirect to
  login.
- Run `vp check` and `vp run @recount/interface#generate-routes` after adding
  the layout route.

## Sources

- [TanStack Router: Authenticated Routes][tanstack-auth-guide]
- [TanStack Router: Router Context][tanstack-router-context-guide]
- [TanStack Router authenticated-routes React example][tanstack-auth-example]
- [Better Auth: client and session options][better-auth-client-docs]
- [Better Auth: session management and cookie caching][better-auth-session-docs]
- [Better Auth React client source][better-auth-react-source]
- [Better Auth session atom source][better-auth-session-atom]
- [Better Auth email OTP client source][better-auth-email-otp-source]

[tanstack-auth-guide]: https://tanstack.com/router/latest/docs/guide/authenticated-routes
[tanstack-router-context-guide]: https://tanstack.com/router/latest/docs/guide/router-context
[tanstack-auth-example]: https://github.com/TanStack/router/tree/main/examples/react/authenticated-routes
[better-auth-client-docs]: https://www.better-auth.com/docs/concepts/client
[better-auth-session-docs]: https://www.better-auth.com/docs/concepts/session-management
[better-auth-react-source]: https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/client/react/index.ts
[better-auth-session-atom]: https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/client/session-atom.ts
[better-auth-session-refresh]: https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/client/session-refresh.ts
[better-auth-email-otp-source]: https://github.com/better-auth/better-auth/blob/main/packages/better-auth/src/plugins/email-otp/client.ts
