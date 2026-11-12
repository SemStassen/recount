// One place for where Recount runs: PlanetScale's `eu-central` is AWS eu-central-1, so the
// Workers that query the database run there too and each query is a short round trip.
export const databaseRegion = { slug: "eu-central" };

export const workerPlacement = { region: "aws:eu-central-1" };
