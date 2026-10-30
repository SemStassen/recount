import { Schema } from "effect";

/**
 * Counts the breaking steps inside `v1`. A change that an older build cannot follow, such as a
 * retired Command tag, raises `protocolRevision`. When the server stops serving builds below a
 * revision, raise `minimumProtocolRevision` to it. Every request carries the revision of the
 * build that sends it, and the server refuses a revision below its minimum.
 */
export const protocolRevision = 1;

export const minimumProtocolRevision = 1;

export const protocolRevisionHeader = "x-recount-protocol-revision" as const;

export const ProtocolRevision = Schema.Int;

export type ProtocolRevision = typeof ProtocolRevision.Type;
