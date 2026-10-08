import { Schema } from "effect";

/** Complete wire query accepted by Screenpipe's activity-summary endpoint. */
export const ScreenpipeActivitySummaryQuery = Schema.Struct({
  start_time: Schema.String,
  end_time: Schema.String,
  app_name: Schema.optionalKey(Schema.NullOr(Schema.String)),
  q: Schema.optionalKey(Schema.NullOr(Schema.String)),
  include_recording: Schema.optionalKey(Schema.Boolean),
  include_memories: Schema.optionalKey(Schema.Boolean),
  include_snippets: Schema.optionalKey(Schema.Boolean),
  include_guidance: Schema.optionalKey(Schema.Boolean),
  max_snippets: Schema.optionalKey(Schema.Finite),
  max_snippet_chars: Schema.optionalKey(Schema.Finite),
  max_memories: Schema.optionalKey(Schema.Finite),
});

export type ScreenpipeActivitySummaryQuery =
  typeof ScreenpipeActivitySummaryQuery.Type;
