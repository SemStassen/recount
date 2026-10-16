import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path } from "effect";
import type { OpenAPI3 } from "openapi-typescript";
import openapiTS, { astToString } from "openapi-typescript";

import { snapshotRevision, screenpipePaths } from "./config.ts";

const generateTypes = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const { specPath } = yield* screenpipePaths;

  const contentsJson = yield* fileSystem.readFileString(specPath);

  const spec = yield* Effect.try(
    () =>
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SAFETY: This build script trusts our captured OpenAPI snapshot; openapi-typescript handles OpenAPI processing.
      JSON.parse(contentsJson) as OpenAPI3
  );

  if (spec["x-recount-screenpipe-snapshot-revision"] !== snapshotRevision) {
    return yield* Effect.die(
      new Error(
        "OpenAPI snapshot is stale. Run the refresh-screenpipe-api command first."
      )
    );
  }

  // Upstream route aliases share operation IDs. Use unique method/path IDs.
  const paths = { ...spec.paths };

  for (const [route, original] of Object.entries(paths)) {
    if ("$ref" in original) {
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
    ] as const) {
      const originalOperation = item[method];

      if (originalOperation !== undefined && !("$ref" in originalOperation)) {
        item[method] = {
          ...originalOperation,
          operationId: `${method} ${route}`,
        };
      }
    }
  }

  const types = yield* Effect.tryPromise(async () =>
    astToString(await openapiTS({ ...spec, paths }))
  );

  const outputPath = path.resolve(
    import.meta.dirname,
    "../../src/recorder/screenpipe/generated/api.gen.ts"
  );

  const contents = `/* oxlint-disable unicorn/no-abusive-eslint-disable */\n/* oxlint-disable */\n// oxfmt-ignore-file\n/**\n * Generated from apps/desktop/src/recorder/screenpipe/generated/openapi.json. Do not edit.\n * Run vp run @recount/desktop#generate-screenpipe-types to regenerate.\n */\n${types}`;

  const previous = (yield* fileSystem.exists(outputPath))
    ? yield* fileSystem.readFileString(outputPath)
    : undefined;

  if (previous !== contents) {
    yield* fileSystem.writeFileString(outputPath, contents);
  }

  yield* Effect.log(`Generated Screenpipe API types at ${outputPath}.`);

  return yield* Effect.void;
});

NodeRuntime.runMain(generateTypes.pipe(Effect.provide(NodeServices.layer)));
