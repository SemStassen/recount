import { FileStorage } from "@recount/runtime-server/file-storage";
import { Effect, Option, Schema } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

// Deployed stages serve uploads on the bucket's own domain. A local bucket has
// no domain, so local development serves it here.
export const localUploadsRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const fileStorage = yield* FileStorage;

    yield* router.add(
      "GET",
      "/uploads/:workspaceId/:fileId",
      Effect.gen(function* () {
        const { workspaceId, fileId } = yield* HttpRouter.schemaPathParams(
          Schema.Struct({ workspaceId: Schema.String, fileId: Schema.String })
        ).pipe(Effect.orDie);

        const file = yield* fileStorage.get(`${workspaceId}/${fileId}`);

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
