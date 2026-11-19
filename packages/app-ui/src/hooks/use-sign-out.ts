import { useToastManager } from "@recount/ui/toast";
import { getRouteApi } from "@tanstack/react-router";
import { Effect, Exit } from "effect";

import { sharedFailureMessage } from "#lib/failure-message.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";

import { useRunEffect } from "./use-run-effect.ts";

const rootRoute = getRouteApi("__root__");

/** Ends the session, then reloads at login so no authenticated state survives. */
export function useSignOut() {
  const navigate = rootRoute.useNavigate();
  const toastManager = useToastManager();
  const runEffect = useRunEffect();

  return async () => {
    const exit = await runEffect(
      Effect.gen(function* () {
        const betterAuthClient = yield* BetterAuthClient;
        yield* betterAuthClient.use(async (client) => await client.signOut());
      })
    );

    Exit.match(exit, {
      onSuccess: () => {
        void navigate({ to: "/login", reloadDocument: true });
      },
      onFailure: (cause) => {
        toastManager.add({
          type: "error",
          title: "Couldn't sign out",
          description: sharedFailureMessage(cause),
        });
      },
    });
  };
}
