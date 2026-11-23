import { Schema } from "effect";

export const SupportMessage = Schema.Trim.check(Schema.isMinLength(1)).pipe(
  Schema.brand("SupportMessage")
);

export type SupportMessage = typeof SupportMessage.Type;
