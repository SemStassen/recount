import { Mailer } from "@recount/notifications-shared";
import type { MailerShape } from "@recount/notifications-shared";
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Config, Effect, Layer } from "effect";

import {
  NotificationEmail,
  NotificationEmailSender,
} from "../../../deployment/email.ts";
import { WebAppWorker } from "../../web/deployment.ts";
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
      ...(stack.stage === "prod" && { name: "recount-notifications-prod" }),
      workersDev: { enabled: false, previewsEnabled: false },
      compatibility: { date: "2026-10-09" },
      env: {
        NOTIFICATION_EMAIL_SENDER: NotificationEmailSender,
        WEB_APP_ORIGIN: Effect.gen(function* () {
          const webAppWorker = yield* WebAppWorker;

          return webAppWorker.url.as<string>();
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

        const emailDeliveryLayer =
          emailClient === undefined
            ? EmailDeliveryConsoleLayer
            : emailDeliveryCloudflareLayer(
                yield* emailClient.raw,
                yield* Config.String("NOTIFICATION_EMAIL_SENDER")
              );

        return mailerLayer({ webAppOrigin }).pipe(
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
    });
  }).pipe(Effect.provide(Cloudflare.Email.SendBinding))
);
