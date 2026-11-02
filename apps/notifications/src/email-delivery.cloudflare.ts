import type * as Cloudflare from "@alchemy.run/cloudflare";
import { Cause, Effect, Layer, Option, Schema } from "effect";

import { EmailDelivery } from "./email-delivery.ts";

type EmailSendClientBinding = Effect.Success<
  Cloudflare.Email.SendClient["raw"]
>;

// Select only safe diagnostic fields from provider errors, never message bodies.
const ProviderErrorDetails = Schema.Struct({
  code: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
});

export const emailDeliveryCloudflareLayer = (
  emailSendBinding: EmailSendClientBinding,
  senderAddress: string
) =>
  Layer.succeed(
    EmailDelivery,
    EmailDelivery.of({
      send: (message) =>
        Effect.promise(
          async () =>
            await emailSendBinding.send({
              ...message,
              from: { email: senderAddress, name: "Recount" },
            })
        ).pipe(
          Effect.tapCause((cause) => {
            const details = Schema.decodeUnknownOption(ProviderErrorDetails)(
              Cause.squash(cause)
            ).pipe(Option.getOrUndefined);

            return Effect.logError("Email submission unconfirmed", {
              provider: "cloudflare",
              errorName: details?.name ?? "UnknownError",
              providerCode: details?.code,
            });
          }),
          Effect.tap(({ messageId }) =>
            Effect.logInfo("Email submission accepted", {
              provider: "cloudflare",
              messageId,
            })
          ),
          Effect.asVoid
        ),
    })
  );
