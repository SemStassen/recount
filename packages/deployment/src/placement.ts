import type * as Cloudflare from "@alchemy.run/cloudflare";
import type * as Planetscale from "@alchemy.run/planetscale";

// One place for where Recount runs: PlanetScale's `eu-central` is AWS eu-central-1, so the
// Workers that query the database run there too and each query is a short round trip.
export const databaseRegion: Planetscale.DatabaseRegion = {
  slug: "eu-central",
};

export const workerPlacement: Cloudflare.Workers.WorkerPlacement = {
  region: "aws:eu-central-1",
};
