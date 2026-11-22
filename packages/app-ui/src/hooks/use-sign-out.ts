import { getRouteApi } from "@tanstack/react-router";
import { Effect, Exit } from "effect";

import { BetterAuthClient } from "#runtime/better-auth-client.ts";

import { useExitToast } from "./use-exit-toast.ts";
import { useRunEffect } from "./use-run-effect.ts";

const rootRoute = getRouteApi("__root__");

/** Ends the session, then reloads at login so no authenticated state survives. */
export function useSignOut() {
  const navigate = rootRoute.useNavigate();
  const exitToast = useExitToast();
  const runEffect = useRunEffect();

  return async () => {
    const exit = await runEffect(
      Effect.gen(function* () {
        const betterAuthClient = yield* BetterAuthClient;
        yield* betterAuthClient.use(async (client) => await client.signOut());
      })
    );

    exitToast(exit, { failure: "Couldn't sign out" });

    if (Exit.isSuccess(exit)) {
      await navigate({ to: "/login", reloadDocument: true });
    }
  };
}
