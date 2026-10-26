import { Mailer } from "@recount/notifications-shared";
import type { MailerShape } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

// Alchemy's proxy can fail in the typed channel, although it returns MailerShape.
// Turn those failures into defects, as the Mailer contract requires.
export const mailerViaWorkerLayer = (notificationsBinding: MailerShape) =>
  Layer.succeed(
    Mailer,
    Mailer.of({
      sendSignInOtp: (params) =>
        notificationsBinding.sendSignInOtp(params).pipe(Effect.orDie),
      sendEmailVerificationOtp: (params) =>
        notificationsBinding
          .sendEmailVerificationOtp(params)
          .pipe(Effect.orDie),
      sendPasswordResetOtp: (params) =>
        notificationsBinding.sendPasswordResetOtp(params).pipe(Effect.orDie),
      sendWorkspaceInvitation: (params) =>
        notificationsBinding.sendWorkspaceInvitation(params).pipe(Effect.orDie),
      sendSupportMessage: (params) =>
        notificationsBinding.sendSupportMessage(params).pipe(Effect.orDie),
    })
  );
