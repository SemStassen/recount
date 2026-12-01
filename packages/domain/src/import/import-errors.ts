import { ExternalClientId } from "@recount/kernel";
import { Schema } from "effect";

export class ImportClientChoiceMissingError extends Schema.TaggedError<ImportClientChoiceMissingError>()(
  "import/ImportClientChoiceMissingError",
  { externalClientId: ExternalClientId }
) {}
