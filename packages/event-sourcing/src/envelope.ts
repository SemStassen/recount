import type { DateTime, Schema } from "effect";

/** Facts about a command that are not domain facts, such as its actor. */
export type Metadata = Schema.JsonObject;

/** A recorded event with where and why it was recorded. */
export interface Envelope<Event> {
  readonly streamType: string;
  readonly streamId: string;
  readonly version: number;
  readonly commandId: string;
  readonly metadata: Metadata;
  readonly recordedAt: DateTime.Utc;
  readonly event: Event;
}
