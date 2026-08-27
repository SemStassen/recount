import { generateUUID, TimeEntryId } from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

export const GeneratedTimeEntryId = TimeEntryId.pipe(
  S.withConstructorDefault(Effect.sync(() => TimeEntryId.make(generateUUID())))
);
