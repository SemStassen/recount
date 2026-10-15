import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as Output from "alchemy/Output";
import { Effect } from "effect";

import { productionEmailDomain } from "./domains.ts";

export const defaultNotificationSenderAddress = `notifications@${productionEmailDomain}`;

export const NotificationEmail = Cloudflare.Email.SendEmail(
  "NotificationEmail",
  { allowedSenderAddresses: [defaultNotificationSenderAddress] }
);

export const notificationSenderAddress = Effect.gen(function* () {
  const isLocalDev = yield* Alchemy.ALCHEMY_DEV;
  const stack = yield* Alchemy.Stack;

  if (isLocalDev || stack.stage !== "prod") {
    return defaultNotificationSenderAddress;
  }

  const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;

  const zoneId = yield* Cloudflare.Zone.resolveZoneId({
    accountId,
    zone: productionEmailDomain,
    hostname: productionEmailDomain,
  });

  // Email Sending leaves inbound routing and the apex MX records alone.
  const domain = yield* Cloudflare.Email.SendingSubdomain(
    "notification-email-domain",
    { zoneId, name: productionEmailDomain, previewEnabled: false }
  );

  // The output dependency orders Worker deployment after domain configuration.
  return domain.name.pipe(Output.map((name) => `notifications@${name}`));
}).pipe(Effect.orDie);
