import { Effect, Option, Schema } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/http";

import { FileStorage } from "../../file-storage/file-storage.ts";

/** Serves stored files at `path` where the bucket has no domain of its own. */
export const localUploadsRouterLayer = (path: `/${string}`) =>
  HttpRouter.use((router) =>
    Effect.gen(function* () {
      const fileStorage = yield* FileStorage;

      yield* router.add(
        "GET",
        `${path}/:workspaceId/:fileId`,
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
