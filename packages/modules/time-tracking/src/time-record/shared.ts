import { generateUUID, TimeRecordId } from "@recount/kernel";
import { Effect } from "effect";
import * as S from "effect/Schema";

export const GeneratedTimeRecordId = TimeRecordId.pipe(
  S.withConstructorDefault(Effect.sync(() => TimeRecordId.make(generateUUID())))
);
