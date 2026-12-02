import { Icons } from "@recount/ui/icons";
import { Effect, Exit } from "effect";

import { defineAction } from "#action/action.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { navigateTo, showExitToast } from "#runtime/ui-services.ts";

export const signOutSessionAction = defineAction({
  id: "session.sign-out",
  label: { short: "Sign out", full: "Sign out" },
  icon: Icons.Logout,
  isAvailable: () => true,
  run: Effect.fnUntraced(function* () {
    const betterAuthClient = yield* BetterAuthClient;

    const exit = yield* Effect.exit(
      betterAuthClient.use(async (client) => await client.signOut())
    );

    yield* showExitToast(exit, { failure: "Couldn't sign out" });

    if (Exit.isFailure(exit)) {
      return;
    }

    yield* navigateTo({ to: "/login", reloadDocument: true });
  }),
});
