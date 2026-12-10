import { Icons } from "@recount/ui/icons";
import { Effect } from "effect";

import { defineAction } from "#action/action.ts";
import {
  revokeOtherSessionsRequest,
  revokeSessionRequest,
} from "#atoms/session.ts";
import type { SessionView } from "#atoms/session.ts";
import { AuthClient } from "#runtime/auth-client.ts";
import { navigateTo } from "#runtime/ui-services.ts";
import { withExitToast } from "#runtime/with-exit-toast.ts";

export const signOutSessionAction = defineAction({
  id: "session.sign-out",
  label: "Sign out",
  icon: Icons.Logout,
  isAvailable: () => true,
  run: Effect.fnUntraced(function* () {
    const authClient = yield* AuthClient;

    yield* withExitToast(
      authClient.use(async (client) => await client.signOut()),
      { failure: "Couldn't sign out" }
    );

    yield* navigateTo({ to: "/login", reloadDocument: true });
  }),
});

export const revokeSessionAction = defineAction<SessionView>({
  id: "session.revoke",
  label: { short: "Revoke", full: "Revoke this session" },
  icon: Icons.Logout,
  isAvailable: () => true,
  confirmation: () => ({
    title: "Revoke this session?",
    description: "You will need to sign in again on that browser or device.",
    confirmLabel: "Revoke session",
  }),
  run: (session) =>
    withExitToast(revokeSessionRequest(session.token), {
      success: "Session revoked",
      failure: "Couldn't revoke session",
    }),
});

export const revokeOthersSessionAction = defineAction({
  id: "session.revoke-others",
  label: { short: "Revoke all", full: "Revoke all other sessions" },
  icon: Icons.Logout,
  isAvailable: () => true,
  confirmation: () => ({
    title: "Revoke all other sessions?",
    description:
      "You will stay signed in here. Other browsers and devices will need to sign in again.",
    confirmLabel: "Revoke all other sessions",
  }),
  run: () =>
    withExitToast(revokeOtherSessionsRequest(), {
      success: "Other sessions revoked",
      failure: "Couldn't revoke other sessions",
    }),
});
