import * as Cloudflare from "@alchemy.run/cloudflare";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Layer } from "effect";

import { NotificationsWorker } from "../../../notifications/deployment.ts";

// Alchemy's proxy can fail in the typed channel, but the Mailer contract has no
// typed errors. Turn those failures into defects.
export const mailerViaWorkerLayer = Effect.gen(function* () {
  const notificationsBinding =
    yield* Cloudflare.Workers.bindWorker(NotificationsWorker);

  return Layer.succeed(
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
      sendWorkspaceMemberSuspended: (params) =>
        notificationsBinding
          .sendWorkspaceMemberSuspended(params)
          .pipe(Effect.orDie),
      sendSupportMessage: (params) =>
        notificationsBinding.sendSupportMessage(params).pipe(Effect.orDie),
    })
  );
});
