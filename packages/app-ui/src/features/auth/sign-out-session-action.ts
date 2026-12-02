import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import { BetterAuthClient } from "#runtime/better-auth-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const signOutSessionAction = defineAction({
  id: "session.sign-out",
  label: "Sign out",
  icon: Icons.Logout,
  isAvailable: () => true,
  run: Effect.fnUntraced(function* () {
    const betterAuthClient = yield* BetterAuthClient;

    yield* withExitToast(
      betterAuthClient.use(async (client) => await client.signOut()),
      { failure: "Couldn't sign out" }
    );

    yield* navigateTo({ to: "/login", reloadDocument: true });
  }),
});
