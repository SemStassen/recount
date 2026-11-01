import { Schema } from "effect";

export const DesktopVersion = Schema.String.check(
  Schema.isPattern(/^\d+\.\d+\.\d+$/u)
);

export type DesktopVersion = typeof DesktopVersion.Type;

export const desktopVersionHeader = "recount-desktop-version";

export const outdatedDesktopStatus = 426;
