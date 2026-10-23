import { describe, expect, test } from "@effect/vitest";

import { reportsPerCase } from "./lint-fixture.ts";

describe("no-service-params", () => {
  test("rejects service Shapes passed as parameters or stored in fields", () => {
    const reports = reportsPerCase("no-service-params", {
      allowed: [
        `const run = Effect.gen(function* () { const recorder = yield* Recorder; return recorder; });`,
        `const fake: Context.Service.Shape<typeof Recorder> = makeFake();`,
        `const layer = Layer.succeed(Recorder, Recorder.of(fake));`,
        `type RecorderMethods = Context.Service.Shape<typeof Recorder>;`,
        `const canStop = (actor: WorkspaceActorShape) => actor.isOwner;`,
      ],
      rejected: [
        `const createMenu = (recorder: Context.Service.Shape<typeof Recorder>) => recorder;`,
        `function check(probe: Context.Service.Shape<typeof Client>["getHealth"]) { return probe; }`,
        `const build = ({ recorder }: { recorder: Context.Service.Shape<typeof Recorder> }) => recorder;`,
        `interface Session { readonly client: Context.Service.Shape<typeof Client>; }`,
        `type Probe = (client: Context.Service.Shape<typeof Client>) => void;`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1]);
  });
});
