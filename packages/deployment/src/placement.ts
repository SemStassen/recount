import type * as Cloudflare from "@alchemy.run/cloudflare";
import type * as Planetscale from "@alchemy.run/planetscale";

// One place for where Recount runs: PlanetScale's `eu-central` is AWS eu-central-1, so the
// Workers that query the database run there too and each query is a short round trip.
export const databaseRegion = {
  slug: "eu-central",
} as const satisfies Planetscale.DatabaseRegion;

export const workerPlacement = {
  region: "aws:eu-central-1",
} as const satisfies Cloudflare.Workers.WorkerPlacement;
