import {
  EmailAddress,
  generateUuid,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { WorkspaceInvitationNotPendingError } from "@recount/protocol/rpc/errors";
import { Array, DateTime, Effect, Option } from "effect";
import { describe, expect, it, vi } from "vite-plus/test";

import { invitationActions } from "../../src/features/settings/members/invitation-actions.ts";
import { runActionTest, viewer } from "../harness/action.ts";

vi.mock(import("../../src/env.ts"), () => ({
  env: {
    VITE_BACKEND_URL: "http://localhost:3001",
    VITE_POSTHOG_KEY: "test-key",
    VITE_POSTHOG_HOST: "https://us.i.posthog.com",
  },
}));

const invitation = {
  id: WorkspaceInvitationId.make(generateUuid()),
  workspaceId: viewer.workspace.id,
  email: EmailAddress.make("ada@example.com"),
  inactiveWorkspaceMemberId: null,
  status: "pending" as const,
  expiresAt: DateTime.nowUnsafe(),
  createdAt: DateTime.nowUnsafe(),
};

const revokeInvitationAction = Array.findFirst(
  invitationActions,
  ({ id }) => id === "invitation.revoke"
).pipe(Option.getOrThrow);

describe("revokeInvitationAction", () => {
  it("asks first, then revokes the invitation", async () => {
    const { calls, questions, toasts } = await runActionTest(
      revokeInvitationAction.run(invitation, viewer),
      {
        handlers: {
          "workspace-invitation/revoke": () =>
            Effect.succeed({ ...invitation, status: "revoked" as const }),
        },
      }
    );

    expect(questions.map(({ confirmLabel }) => confirmLabel)).toStrictEqual([
      "Revoke invitation",
    ]);
    expect(calls.map(({ tag, payload }) => ({ tag, payload }))).toStrictEqual([
      { tag: "workspace-invitation/revoke", payload: { id: invitation.id } },
    ]);
    expect(toasts).toStrictEqual([
      { type: "success", title: "Invitation for ada@example.com revoked" },
    ]);
  });

  it("revokes nothing when the person cancels", async () => {
    const { calls, toasts } = await runActionTest(
      revokeInvitationAction.run(invitation, viewer),
      { answer: "cancel" }
    );

    expect(calls).toStrictEqual([]);
    expect(toasts).toStrictEqual([]);
  });

  it("names the reason when the invitation is no longer pending", async () => {
    const { toasts } = await runActionTest(
      revokeInvitationAction.run(invitation, viewer),
      {
        handlers: {
          "workspace-invitation/revoke": () =>
            Effect.fail(
              new WorkspaceInvitationNotPendingError({ status: "accepted" })
            ),
        },
      }
    );

    expect(toasts).toStrictEqual([
      {
        type: "error",
        title: "Couldn't revoke invitation",
        description: "This invitation was already accepted or revoked.",
      },
    ]);
  });
});
