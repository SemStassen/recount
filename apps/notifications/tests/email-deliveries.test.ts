import { describe, expect, it } from "@effect/vitest";
import {
  EmailAddress,
  UserId,
  WorkspaceId,
  WorkspaceInvitationId,
} from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

import { EmailDelivery } from "../src/email-delivery.ts";
import type { EmailMessage } from "../src/email-delivery.ts";
import { mailerLayer } from "../src/mailer.tsx";

const makeMailerLayer = (
  messages: Array<EmailMessage>,
  webAppOrigin = "https://app.recount.dev"
) =>
  mailerLayer({ webAppOrigin, supportRecipient: "support@recount.dev" }).pipe(
    Layer.provide(
      Layer.succeed(
        EmailDelivery,
        EmailDelivery.of({
          send: (message) =>
            Effect.sync(() => {
              messages.push(message);
            }),
        })
      )
    )
  );

describe("notification email delivery", () => {
  it.effect(
    "sends each OTP with its purpose through the supplied delivery port",
    () => {
      const messages: Array<EmailMessage> = [];
      const email = EmailAddress.make("recipient@example.com");

      return Effect.gen(function* () {
        const mailer = yield* Mailer;

        yield* mailer.sendSignInOtp({ email, otp: "123456" });
        yield* mailer.sendEmailVerificationOtp({ email, otp: "123456" });
        yield* mailer.sendPasswordResetOtp({ email, otp: "123456" });

        expect(new Set(messages.map((message) => message.subject)).size).toBe(
          3
        );

        for (const message of messages) {
          expect(message.to).toBe("recipient@example.com");
          expect(message.text).toContain("123456");
          expect(message.html).toContain("123456");
        }
      }).pipe(Effect.provide(makeMailerLayer(messages)));
    }
  );

  it.effect(
    "sends an invitation with safe HTML and the configured web origin",
    () => {
      const messages: Array<EmailMessage> = [];

      return Effect.gen(function* () {
        const mailer = yield* Mailer;

        yield* mailer.sendWorkspaceInvitation({
          email: EmailAddress.make("recipient@example.com"),
          workspace: {
            id: WorkspaceId.make("0195b0f2-8b61-7000-8000-000000000002"),
            name: 'Design & <script>alert("x")</script>',
          },
          inviterName: "Alice <b>Admin</b>",
          invitationId: WorkspaceInvitationId.make(
            "0195b0f2-8b61-7000-8000-000000000001"
          ),
        });

        expect(messages).toHaveLength(1);
        expect(messages[0]).toMatchObject({
          to: "recipient@example.com",
          subject: "You're invited to a Recount workspace",
        });
        expect(messages[0]?.text).toContain("Alice <b>Admin</b>");
        expect(messages[0]?.text).toContain(
          'Design & <script>alert("x")</script>'
        );
        expect(messages[0]?.text).toContain(
          "https://app.recount.dev/invite/0195b0f2-8b61-7000-8000-000000000001/accept"
        );
        expect(messages[0]?.html).toContain("Alice &lt;b&gt;Admin&lt;/b&gt;");
        expect(messages[0]?.html).toContain(
          "Design &amp; &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
        );
        expect(messages[0]?.html).toContain(
          'href="https://app.recount.dev/invite/0195b0f2-8b61-7000-8000-000000000001/accept"'
        );
        expect(messages[0]?.html).not.toContain("<script>");
      }).pipe(
        Effect.provide(makeMailerLayer(messages, "https://app.recount.dev/"))
      );
    }
  );

  it.effect("tells a removed Member which Workspace they lost", () => {
    const messages: Array<EmailMessage> = [];

    return Effect.gen(function* () {
      const mailer = yield* Mailer;

      yield* mailer.sendWorkspaceMemberRemoved({
        email: EmailAddress.make("recipient@example.com"),
        workspace: {
          id: WorkspaceId.make("0195b0f2-8b61-7000-8000-000000000002"),
          name: "Northwind <b>Studio</b>",
        },
      });

      expect(messages).toHaveLength(1);
      expect(messages[0]?.to).toBe("recipient@example.com");
      expect(messages[0]?.text).toContain("Northwind <b>Studio</b>");
      expect(messages[0]?.html).not.toContain("<b>Studio</b>");
    }).pipe(Effect.provide(makeMailerLayer(messages)));
  });

  it.effect(
    "sends a support message to the configured recipient with a reply to the sender",
    () => {
      const messages: Array<EmailMessage> = [];

      return Effect.gen(function* () {
        const mailer = yield* Mailer;

        yield* mailer.sendSupportMessage({
          message: "The <b>timer</b> stops.",
          sender: {
            id: UserId.make("0195b0f2-8b61-7000-8000-000000000003"),
            fullName: "Alice",
            email: EmailAddress.make("alice@example.com"),
          },
          workspaceId: WorkspaceId.make("0195b0f2-8b61-7000-8000-000000000002"),
        });

        expect(messages).toHaveLength(1);
        expect(messages[0]).toMatchObject({
          to: "support@recount.dev",
          replyTo: "alice@example.com",
        });
        expect(messages[0]?.text).toContain("The <b>timer</b> stops.");
        expect(messages[0]?.text).toContain("alice@example.com");
        expect(messages[0]?.text).toContain(
          "0195b0f2-8b61-7000-8000-000000000002"
        );
        expect(messages[0]?.html).not.toContain("<b>timer</b>");
      }).pipe(Effect.provide(makeMailerLayer(messages)));
    }
  );
});
