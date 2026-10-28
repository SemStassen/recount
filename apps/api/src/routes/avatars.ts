import { FileStorage } from "@recount/runtime-server/file-storage";
import { Effect, Option, Schema } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

// Avatar keys are random and never reused, so anyone may read them and caches
// may keep them forever.
export const avatarsRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const fileStorage = yield* FileStorage;

    yield* router.add(
      "GET",
      "/avatars/:id",
      Effect.gen(function* () {
        const { id } = yield* HttpRouter.schemaPathParams(
          Schema.Struct({ id: Schema.String })
        ).pipe(Effect.orDie);

        const file = yield* fileStorage.get(`avatars/${id}`);

        return Option.match(file, {
          onNone: () => HttpServerResponse.empty({ status: 404 }),
          onSome: ({ bytes, contentType }) =>
            HttpServerResponse.uint8Array(bytes, {
              contentType,
              headers: {
                "cache-control": "public, max-age=31536000, immutable",
                "x-content-type-options": "nosniff",
              },
            }),
        });
      })
    );
  })
);
