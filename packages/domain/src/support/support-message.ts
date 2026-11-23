import { Schema } from "effect";

export const SupportMessage = Schema.NonEmptyString.pipe(
  Schema.brand("SupportMessage")
);

export type SupportMessage = typeof SupportMessage.Type;
