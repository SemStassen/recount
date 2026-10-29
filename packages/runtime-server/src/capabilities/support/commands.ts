import { Schema } from "effect";

export const SendSupportMessageCommand = Schema.Struct({
  message: Schema.NonEmptyString,
});

export type SendSupportMessageCommand = typeof SendSupportMessageCommand.Type;
