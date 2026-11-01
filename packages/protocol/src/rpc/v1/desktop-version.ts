import { Schema } from "effect";

export const DesktopVersion = Schema.String.check(
  Schema.isPattern(/^\d+\.\d+\.\d+$/u)
);

export type DesktopVersion = typeof DesktopVersion.Type;

/**
 * A desktop build sends its version with every request, so the server can refuse builds below
 * its minimum. A browser always runs the latest deploy and sends no version.
 */
export const desktopVersionHeader = "recount-desktop-version";

/**
 * The server answers a desktop build below its minimum with this HTTP status, before it reads the
 * request. A payload that the server no longer decodes then still gets this one clear answer.
 */
export const outdatedDesktopStatus = 426;
