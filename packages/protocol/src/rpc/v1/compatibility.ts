import { Option, Schema } from "effect";

export const ProtocolRevision = Schema.String.check(
  Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)
);

export type ProtocolRevision = typeof ProtocolRevision.Type;

/**
 * Dates the breaking steps inside `v1`. A change that an older build cannot follow, such as a
 * retired Command tag, sets `protocolRevision` to the day of the change. When the server stops
 * serving builds below a revision, raise `minimumProtocolRevision` to it. Every request carries
 * the revision of the build that sends it, and the server refuses a revision below its minimum.
 * Revisions are ISO dates, so they order as strings.
 */
export const protocolRevision: ProtocolRevision = "2026-10-31";

export const minimumProtocolRevision: ProtocolRevision = "2026-10-31";

/**
 * The highest revision that a released desktop build sends. Its surface is fixed: a breaking
 * change sets a new `protocolRevision` first. The desktop release refuses a build whose revision
 * is not released.
 */
export const releasedProtocolRevision: Option.Option<ProtocolRevision> =
  Option.none();

export const protocolRevisionHeader = "x-recount-protocol-revision" as const;
