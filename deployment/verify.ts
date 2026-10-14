import * as BunRuntime from "@effect/platform-bun/BunRuntime";
import * as BunServices from "@effect/platform-bun/BunServices";
import { Console, Effect, Layer, Schedule, Schema } from "effect";
import { Command, Flag } from "effect/cli";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";

import { previewOrigin, resolveDeployment, workerNames } from "./config.ts";

export const verifyDeployment = Effect.fn("verifyDeployment")(function* (
  stage: string
) {
  const target = resolveDeployment(stage, false);

  if (target.stage === "local") {
    return yield* Effect.die(
      new Error("Only remote deployments can be verified.")
    );
  }

  const web = target.webOrigin;

  const api =
    target.stage === "production"
      ? `https://${target.clientApiDomain}`
      : previewOrigin(stage, workerNames.api);

  const client = HttpClient.filterStatusOk(yield* HttpClient.HttpClient);

  yield* Effect.all(
    [
      client.get(`${api}/health`, { headers: { Origin: web } }).pipe(
        Effect.flatMap(
          HttpClientResponse.schemaJson(
            Schema.Struct({
              body: Schema.Struct({ status: Schema.Literal("ok") }),
              headers: Schema.Struct({
                "access-control-allow-origin": Schema.Literal(web),
                "access-control-allow-credentials": Schema.Literal("true"),
              }),
            })
          )
        )
      ),
      client.get(web),
    ],
    { concurrency: 2, discard: true }
  ).pipe(
    Effect.timeout("10 seconds"),
    Effect.retry(
      Schedule.recurs(11).pipe(
        Schedule.addDelay(() => Effect.succeed("5 seconds"))
      )
    ),
    Effect.catch(() =>
      Effect.die(
        new Error(
          "Could not verify database health, frontend, and CORS. Inspect the deployment before retrying; applied migrations are not rolled back."
        )
      )
    )
  );

  return yield* Console.log(
    `Verified ${stage}\nWeb: ${web}\nAPI: ${api}/health`
  );
});

const cli = Command.make(
  "verify",
  { stage: Flag.String("stage") },
  ({ stage }) => verifyDeployment(stage)
);

if (import.meta.main) {
  BunRuntime.runMain(
    Command.run(cli, { version: "0.0.0" }).pipe(
      Effect.provide(Layer.merge(BunServices.layer, FetchHttpClient.layer))
    )
  );
}
