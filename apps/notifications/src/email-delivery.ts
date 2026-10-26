import type { EmailAddress } from "@recount/kernel";
import type { Effect } from "effect";
import { Context } from "effect";

export interface EmailMessage {
  readonly to: EmailAddress;
  readonly subject: string;
  readonly text: string;
  readonly html?: string;
  readonly replyTo?: EmailAddress;
}

interface EmailDeliveryShape {
  /** Acceptance by the provider, not confirmation of inbox delivery. */
  readonly send: (message: EmailMessage) => Effect.Effect<void>;
}

export class EmailDelivery extends Context.Service<
  EmailDelivery,
  EmailDeliveryShape
>()("@recount/notifications/EmailDelivery") {}
