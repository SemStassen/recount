import { Mailer } from "@recount/notifications-shared";
import type { MailerShape } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

// Alchemy's proxy can fail in the typed channel despite returning MailerShape.
// Normalize those failures to match Mailer's defect-only contract.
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
    })
  );
