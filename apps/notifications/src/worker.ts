import * as Cloudflare from "@alchemy.run/cloudflare";
import {
  notificationEmail,
  notificationSenderAddress,
} from "@recount/deployment/email";
import { Mailer } from "@recount/notifications-shared";
import * as Alchemy from "alchemy";
import { Config, Effect, Layer } from "effect";

import { WebWorker } from "../../web/deployment.ts";
import { NotificationsWorker } from "../deployment.ts";
import { emailDeliveryCloudflareLayer } from "./email-delivery.cloudflare.ts";
import { emailDeliveryConsoleLayer } from "./email-delivery.console.ts";
import { mailerLayer } from "./mailer.tsx";

export default NotificationsWorker.make(
  Effect.gen(function* () {
    if (globalThis.__ALCHEMY_RUNTIME__ === true) {
      return { main: import.meta.url };
    }

    const stack = yield* Alchemy.Stack;

    return {
      main: import.meta.url,
      name: `notifications-${stack.stage}`,
      workersDev: { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      dev: { port: 1338, strictPort: true },
      env: {
        NOTIFICATION_EMAIL_SENDER: notificationSenderAddress,
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webWorker = yield* WebWorker;

          return webWorker.url.as<string>();
        }),
      },
    };
  }),
  Effect.gen(function* () {
    const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
    const runtimeContext = yield* Alchemy.RuntimeContext;

    const emailClient = isLocalDev
      ? undefined
      : yield* notificationEmail.pipe(
          Effect.flatMap((email) => Cloudflare.Email.Send(email))
        );

    const configuredMailerLayer = Layer.unwrap(
      Effect.gen(function* () {
        const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN");

        const emailDeliveryLayer =
          emailClient === undefined
            ? emailDeliveryConsoleLayer
            : yield* Effect.zipWith(
                emailClient.raw,
                Config.String("NOTIFICATION_EMAIL_SENDER"),
                emailDeliveryCloudflareLayer
              );

        return mailerLayer({
          webAppOrigin,
          // The maintainer's own inbox until Recount has a support address.
          supportRecipient: "semstassen@gmail.com",
        }).pipe(Layer.provide(emailDeliveryLayer));
      }).pipe(Effect.orDie)
    );

    const provideMailer = <A>(effect: Effect.Effect<A, never, Mailer>) =>
      effect.pipe(
        Effect.provide(configuredMailerLayer),
        Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
      );

    return NotificationsWorker.of({
      sendSignInOtp: Effect.fn("NotificationsWorker.sendSignInOtp")(function* (
        params
      ) {
        const mailer = yield* Mailer;

        return yield* mailer.sendSignInOtp(params);
      }, provideMailer),
      sendEmailVerificationOtp: Effect.fn(
        "NotificationsWorker.sendEmailVerificationOtp"
      )(function* (params) {
        const mailer = yield* Mailer;

        return yield* mailer.sendEmailVerificationOtp(params);
      }, provideMailer),
      sendPasswordResetOtp: Effect.fn(
        "NotificationsWorker.sendPasswordResetOtp"
      )(function* (params) {
        const mailer = yield* Mailer;

        return yield* mailer.sendPasswordResetOtp(params);
      }, provideMailer),
      sendWorkspaceInvitation: Effect.fn(
        "NotificationsWorker.sendWorkspaceInvitation"
      )(function* (params) {
        const mailer = yield* Mailer;

        return yield* mailer.sendWorkspaceInvitation(params);
      }, provideMailer),
      sendWorkspaceMemberSuspended: Effect.fn(
        "NotificationsWorker.sendWorkspaceMemberSuspended"
      )(function* (params) {
        const mailer = yield* Mailer;

        return yield* mailer.sendWorkspaceMemberSuspended(params);
      }, provideMailer),
      sendSupportMessage: Effect.fn("NotificationsWorker.sendSupportMessage")(
        function* (params) {
          const mailer = yield* Mailer;

          return yield* mailer.sendSupportMessage(params);
        },
        provideMailer
      ),
    });
  }).pipe(Effect.provide(Cloudflare.Email.SendBinding))
);
