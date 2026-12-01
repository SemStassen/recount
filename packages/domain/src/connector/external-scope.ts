import { ExternalScopeId } from "@recount/kernel";
import { Schema } from "effect";

/** An external scope that credentials reach, such as a Toggl workspace. The import of a source whose credentials reach several reads the chosen one. */
export const ExternalScope = Schema.Struct({
  externalScopeId: ExternalScopeId,
  name: Schema.String,
}).annotate({ identifier: "ExternalScope" });

export type ExternalScope = typeof ExternalScope.Type;
