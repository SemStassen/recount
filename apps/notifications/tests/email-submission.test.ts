import { expect, it } from "@effect/vitest";
import {
  EmailAddress,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Cause, Effect, Exit, Layer, Logger } from "effect";

import { emailDeliveryCloudflareLayer } from "../src/email-delivery.cloudflare.ts";
import { mailerLayer } from "../src/mailer.tsx";

it.effect(
  "correlates provider submissions without logging email content or retrying failures",
  () => {
    const logs: Array<ReturnType<typeof Logger.formatStructured.log>> = [];

    const logger = Logger.make((options) => {
      logs.push(Logger.formatStructured.log(options));
    });

    const failure = Object.assign(new Error("sensitive provider detail"), {
      code: "E_RATE_LIMIT_EXCEEDED",
    });

    let attempts = 0;

    const delivery = emailDeliveryCloudflareLayer(
      {
        send: async () => {
          attempts += 1;

          if (attempts === 2) {
            throw failure;
          }

          return await Promise.resolve({ messageId: "provider-message-1" });
        },
      },
      "notifications@recount.dev"
    );

    const invitationId = WorkspaceInvitationId.make(
      "0195b0f2-8b61-7000-8000-000000000001"
    );

    const email = EmailAddress.make("recipient@example.com");

    return Effect.gen(function* () {
      const mailer = yield* Mailer;

      yield* mailer.sendWorkspaceInvitation({
        email,
        invitationId,
        workspace: {
          id: WorkspaceId.make("0195b0f2-8b61-7000-8000-000000000002"),
          name: "Private workspace name",
        },
        inviterName: "Private inviter name",
      });

      const exit = yield* mailer
        .sendSignInOtp({ email, otp: "739251" })
        .pipe(Effect.exit);

      expect(Exit.isFailure(exit)).toBe(true);

      if (Exit.isFailure(exit)) {
        expect(Cause.squash(exit.cause)).toBe(failure);
      }

      expect(attempts).toBe(2);
      expect(logs).toHaveLength(2);
      expect(logs[0]).toMatchObject({
        level: "INFO",
        message: [
          "Email submission accepted",
          {
            provider: "cloudflare",
            messageId: "provider-message-1",
          },
        ],
        annotations: { notificationKind: "workspace-invitation", invitationId },
      });
      expect(logs[1]).toMatchObject({
        level: "ERROR",
        message: [
          "Email submission unconfirmed",
          {
            provider: "cloudflare",
            errorName: "Error",
            providerCode: "E_RATE_LIMIT_EXCEEDED",
          },
        ],
        annotations: { notificationKind: "sign-in-otp" },
      });
      expect(logs[1]?.annotations).not.toHaveProperty("invitationId");
      const logged = JSON.stringify(logs);

      for (const secret of [
        email,
        "739251",
        "Private workspace name",
        "Private inviter name",
        failure.message,
      ]) {
        expect(logged).not.toContain(secret);
      }
    }).pipe(
      Effect.provide([
        mailerLayer({
          webAppOrigin: "https://app.recount.dev",
          supportRecipient: "support@recount.dev",
        }).pipe(Layer.provide(delivery)),
        Logger.layer([logger], { mergeWithExisting: false }),
      ])
    );
  }
);
