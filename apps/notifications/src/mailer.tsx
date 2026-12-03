import { EmailAddress, HttpUrlFromString } from "@recount/kernel";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer, Schema } from "effect";
import type { ReactElement } from "react";
import { render, toPlainText } from "react-email";

import { EmailDelivery } from "./email-delivery.ts";
import type { EmailMessage } from "./email-delivery.ts";
import { OtpEmail } from "./emails/otp-email.tsx";
import { SupportMessageEmail } from "./emails/support-message-email.tsx";
import { WorkspaceInvitationEmail } from "./emails/workspace-invitation-email.tsx";
import { WorkspaceMemberSuspendedEmail } from "./emails/workspace-member-suspended-email.tsx";

const MailerOptions = Schema.Struct({
  webAppOrigin: HttpUrlFromString,
  supportRecipient: EmailAddress,
});

export const mailerLayer = (options: typeof MailerOptions.Encoded) =>
  Layer.effect(
    Mailer,
    Effect.gen(function* () {
      const config = yield* Schema.decodeEffect(MailerOptions)(options).pipe(
        Effect.orDie
      );

      const emailDelivery = yield* EmailDelivery;

      const sendEmail = Effect.fn("Mailer.sendEmail")(
        function* (
          notificationKind: string,
          envelope: Pick<EmailMessage, "to" | "subject" | "replyTo">,
          content: ReactElement
        ) {
          const html = yield* Effect.promise(async () => await render(content));

          yield* emailDelivery.send({
            ...envelope,
            html,
            text: toPlainText(html),
          });
        },
        (effect, notificationKind) =>
          Effect.annotateLogs(effect, { notificationKind })
      );

      return Mailer.of({
        sendSignInOtp: (params) =>
          sendEmail(
            "sign-in-otp",
            { to: params.email, subject: "Your Recount sign-in code" },
            <OtpEmail
              title="Your Recount sign-in code"
              instruction="Use this code to sign in to Recount:"
              otp={params.otp}
            />
          ),
        sendEmailVerificationOtp: (params) =>
          sendEmail(
            "email-verification-otp",
            { to: params.email, subject: "Verify your Recount email address" },
            <OtpEmail
              title="Verify your Recount email address"
              instruction="Use this code to verify your email address for Recount:"
              otp={params.otp}
            />
          ),
        sendPasswordResetOtp: (params) =>
          sendEmail(
            "password-reset-otp",
            { to: params.email, subject: "Reset your Recount password" },
            <OtpEmail
              title="Reset your Recount password"
              instruction="Use this code to reset your Recount password:"
              otp={params.otp}
            />
          ),

        sendWorkspaceInvitation: (params) =>
          sendEmail(
            "workspace-invitation",
            {
              to: params.email,
              subject: "You're invited to a Recount workspace",
            },
            <WorkspaceInvitationEmail
              acceptUrl={
                new URL(
                  `/invite/${params.invitationId}/accept`,
                  config.webAppOrigin
                ).href
              }
              inviterName={params.inviterName}
              workspaceName={params.workspace.name}
            />
          ).pipe(Effect.annotateLogs({ invitationId: params.invitationId })),

        sendWorkspaceMemberSuspended: (params) =>
          sendEmail(
            "workspace-member-suspended",
            {
              to: params.email,
              subject: "You were suspended from a Recount workspace",
            },
            <WorkspaceMemberSuspendedEmail
              workspaceName={params.workspace.name}
            />
          ).pipe(Effect.annotateLogs({ workspaceId: params.workspace.id })),

        sendSupportMessage: (params) =>
          sendEmail(
            "support-message",
            {
              to: config.supportRecipient,
              replyTo: params.sender.email,
              subject: `Support message from ${params.sender.fullName}`,
            },
            <SupportMessageEmail
              message={params.message}
              sender={params.sender}
              workspaceId={params.workspaceId}
            />
          ),
      });
    })
  );
