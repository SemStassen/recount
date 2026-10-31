import { Schema } from "effect";

export const ProtocolRevision = Schema.Int;

export type ProtocolRevision = typeof ProtocolRevision.Type;

/**
 * Counts the breaking steps inside `v1`. A change that an older build cannot follow, such as a
 * retired Command tag, raises `protocolRevision`. When the server stops serving builds below a
 * revision, raise `minimumProtocolRevision` to it. Every request carries the revision of the
 * build that sends it, and the server refuses a revision below its minimum.
 */
export const protocolRevision: ProtocolRevision = 1;

export const minimumProtocolRevision: ProtocolRevision = 1;

/**
 * The highest revision that a released desktop build sends. Its surface is fixed: a breaking
 * change raises `protocolRevision` first. The desktop release refuses a build whose revision is
 * not released.
 */
export const releasedProtocolRevision: ProtocolRevision = 0;

export const protocolRevisionHeader = "x-recount-protocol-revision" as const;
