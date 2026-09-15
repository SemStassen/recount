import { NodeServices } from "@effect/platform-node";
import { Effect, FileSystem, Path, Schema } from "effect";
import openapiTS, { astToString } from "openapi-typescript";

import { snapshotRevision, specPath } from "./config.ts";

const isRecord = Schema.is(Schema.Record(Schema.String, Schema.Unknown));

const generateTypes = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spec = yield* fileSystem
    .readFileString(specPath)
    .pipe(
      Effect.flatMap(
        Schema.decodeUnknownEffect(
          Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown))
        )
      )
    );

  if (spec["x-recount-screenpipe-snapshot-revision"] !== snapshotRevision) {
    yield* Effect.fail(
      new Error(
        "OpenAPI snapshot is stale. Run the refresh-screenpipe-api command first."
      )
    );
  }

  // Upstream route aliases share operation IDs. Use unique method/path IDs.
  if (!isRecord(spec.paths)) {
    yield* Effect.fail(new Error("OpenAPI snapshot has no paths."));
  }
  const paths = { ...(isRecord(spec.paths) ? spec.paths : {}) };
  for (const [route, original] of Object.entries(paths)) {
    if (!isRecord(original)) {
      continue;
    }
    const item = { ...original };
    paths[route] = item;
    for (const method of [
      "get",
      "post",
      "put",
      "patch",
      "delete",
      "head",
      "options",
      "trace",
    ]) {
      if (isRecord(item[method])) {
        item[method] = { ...item[method], operationId: `${method} ${route}` };
      }
    }
  }

  const types = yield* Effect.tryPromise(async () =>
    astToString(await openapiTS(JSON.stringify({ ...spec, paths })))
  );
  const outputPath = path.resolve(
    import.meta.dirname,
    "../../src/tracker/screenpipe/generated/api.gen.ts"
  );

  const contents = `/* oxlint-disable unicorn/no-abusive-eslint-disable */\n/* oxlint-disable */\n// oxfmt-ignore-file\n/**\n * Generated from apps/desktop/src/tracker/screenpipe/generated/openapi.json. Do not edit.\n * Run vp run @recount/desktop#generate-screenpipe-types to regenerate.\n */\n${types}`;
  const previous = (yield* fileSystem.exists(outputPath))
    ? yield* fileSystem.readFileString(outputPath)
    : undefined;
  if (previous !== contents) {
    yield* fileSystem.writeFileString(outputPath, contents);
  }

  yield* Effect.log(`Generated Screenpipe API types at ${outputPath}.`);
});

await Effect.runPromise(generateTypes.pipe(Effect.provide(NodeServices.layer)));
