import { Schema } from "effect";

/**
 * Dates the breaking steps inside `v1`. A change that an older build cannot follow, such as a
 * retired Command tag, sets `protocolRevision` to the day of the change. When the server stops
 * serving builds below a revision, raise `minimumProtocolRevision` to it. Every request carries
 * the revision of the build that sends it, and the server refuses a revision below its minimum.
 * Revisions are ISO dates, so they order as strings.
 */
export const ProtocolRevision = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)
);

export type ProtocolRevision = typeof ProtocolRevision.Type;

export const protocolRevision: ProtocolRevision = "2026-10-31";

export const minimumProtocolRevision: ProtocolRevision = "2026-10-31";

export const protocolRevisionHeader = "x-recount-protocol-revision" as const;
