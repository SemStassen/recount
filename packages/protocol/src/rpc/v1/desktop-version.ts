import { Order, Schema } from "effect";

/** The `MAJOR.MINOR.PATCH` version of a desktop build, as its update feed names it. */
export const DesktopVersion = Schema.String.check(
  Schema.isPattern(/^\d+\.\d+\.\d+$/u)
);

export type DesktopVersion = typeof DesktopVersion.Type;

/** Orders versions by their numbers, so 0.4.9 comes before 0.4.10. */
export const desktopVersionOrder = Order.mapInput(
  Order.Tuple([Order.Number, Order.Number, Order.Number]),
  (version: DesktopVersion) => {
    const [major, , minor, , patch] = Schema.decodeUnknownSync(
      Schema.TemplateLiteralParser([
        Schema.Int,
        ".",
        Schema.Int,
        ".",
        Schema.Int,
      ])
    )(version);

    return [major, minor, patch] as const;
  }
);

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
