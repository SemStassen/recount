import { Database } from "@recount/db";
import { Effect } from "effect";
import { HttpServerResponse, HttpRouter } from "effect/http";

export const HealthRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const database = yield* Database;

    yield* router.add(
      "GET",
      "/health",
      Effect.gen(function* () {
        yield* database.drizzle.execute("SELECT 1").pipe(Effect.orDie);

        return yield* HttpServerResponse.json(
          { status: "ok" },
          { headers: { "cache-control": "no-store" } }
        );
      })
    );
  })
);
