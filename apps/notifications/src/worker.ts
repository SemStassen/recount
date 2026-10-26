import {
  NotificationEmail,
  notificationSenderAddress,
} from "@recount/deployment/email";
import { Mailer } from "@recount/notifications-shared";
import type { MailerShape } from "@recount/notifications-shared";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer } from "effect";

import { WebWorker } from "../../web/deployment.ts";
import { NotificationsWorker } from "../deployment.ts";
import { emailDeliveryCloudflareLayer } from "./email-delivery.cloudflare.ts";
import { EmailDeliveryConsoleLayer } from "./email-delivery.console.ts";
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
        // The maintainer's own inbox until Recount has a support address.
        SUPPORT_EMAIL_RECIPIENT: "semstassen@gmail.com",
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
      : yield* Cloudflare.Email.Send(yield* NotificationEmail);

    const configuredMailerLayer = Layer.unwrap(
      Effect.gen(function* () {
        const webAppOrigin = yield* Config.String("WEB_APP_ORIGIN");

        const supportRecipient = yield* Config.String(
          "SUPPORT_EMAIL_RECIPIENT"
        );

        const emailDeliveryLayer =
          emailClient === undefined
            ? EmailDeliveryConsoleLayer
            : emailDeliveryCloudflareLayer(
                yield* emailClient.raw,
                yield* Config.String("NOTIFICATION_EMAIL_SENDER")
              );

        return mailerLayer({ webAppOrigin, supportRecipient }).pipe(
          Layer.provide(emailDeliveryLayer)
        );
      }).pipe(Effect.orDie)
    );

    const useMailer = <A>(use: (mailer: MailerShape) => Effect.Effect<A>) =>
      Effect.gen(function* () {
        return yield* use(yield* Mailer);
      }).pipe(
        Effect.provide(configuredMailerLayer),
        Effect.provideService(Alchemy.RuntimeContext, runtimeContext)
      );

    return NotificationsWorker.of({
      sendSignInOtp: (params) =>
        useMailer((mailer) => mailer.sendSignInOtp(params)),
      sendEmailVerificationOtp: (params) =>
        useMailer((mailer) => mailer.sendEmailVerificationOtp(params)),
      sendPasswordResetOtp: (params) =>
        useMailer((mailer) => mailer.sendPasswordResetOtp(params)),
      sendWorkspaceInvitation: (params) =>
        useMailer((mailer) => mailer.sendWorkspaceInvitation(params)),
      sendSupportMessage: (params) =>
        useMailer((mailer) => mailer.sendSupportMessage(params)),
    });
  }).pipe(Effect.provide(Cloudflare.Email.SendBinding))
);
