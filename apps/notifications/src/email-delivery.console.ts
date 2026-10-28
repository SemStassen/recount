import { Effect, Layer } from "effect";

import { EmailDelivery } from "./email-delivery.ts";

export const emailDeliveryConsoleLayer = Layer.succeed(
  EmailDelivery,
  EmailDelivery.of({
    send: (message) =>
      Effect.logInfo("Email delivery (development)", {
        to: message.to,
        subject: message.subject,
        text: message.text,
      }),
  })
);
