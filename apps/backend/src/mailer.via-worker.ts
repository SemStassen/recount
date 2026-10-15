import { Mailer } from "@recount/notifications-shared";
import type { MailerShape } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

// Alchemy's proxy can fail in the typed channel despite returning MailerShape.
// Normalize those failures to match Mailer's defect-only contract.
export const mailerViaWorkerLayer = (notifications: MailerShape) =>
  Layer.succeed(
    Mailer,
    Mailer.of({
      sendSignInOtp: (params) =>
        notifications.sendSignInOtp(params).pipe(Effect.orDie),
      sendEmailVerificationOtp: (params) =>
        notifications.sendEmailVerificationOtp(params).pipe(Effect.orDie),
      sendPasswordResetOtp: (params) =>
        notifications.sendPasswordResetOtp(params).pipe(Effect.orDie),
      sendWorkspaceInvitation: (params) =>
        notifications.sendWorkspaceInvitation(params).pipe(Effect.orDie),
    })
  );
