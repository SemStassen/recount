import { Schema } from "effect";

const UUIDV7 = <B extends string>(identifier: B) =>
  Schema.String.check(Schema.isUUID(7)).pipe(Schema.brand(identifier));

export type CommandId = typeof CommandId.Type;
export const CommandId = UUIDV7("CommandId");

export type TrackedTimeId = typeof TrackedTimeId.Type;
export const TrackedTimeId = UUIDV7("TrackedTimeId");
