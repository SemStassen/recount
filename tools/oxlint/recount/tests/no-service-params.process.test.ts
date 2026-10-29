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
        `interface MailerShape { readonly send: (params: SendParams) => Effect.Effect<void>; }`,
        `class Mailer extends Context.Service<Mailer, MailerShape>()("Mailer") {}`,
        `const resolve: () => Effect.Effect<WorkspaceActorShape> = makeResolve();`,
        `interface ProvidersShape { readonly get: (provider: Provider) => ProviderShape; }`,
        `class Providers { static readonly layer = make(() => ({ float }) satisfies Record<Provider, ProviderShape>); }`,
      ],
      rejected: [
        `const createMenu = (recorder: Context.Service.Shape<typeof Recorder>) => recorder;`,
        `function check(probe: Context.Service.Shape<typeof Client>["getHealth"]) { return probe; }`,
        `const build = ({ recorder }: { recorder: Context.Service.Shape<typeof Recorder> }) => recorder;`,
        `interface Session { readonly client: Context.Service.Shape<typeof Client>; }`,
        `type Probe = (client: Context.Service.Shape<typeof Client>) => void;`,
        `const useMailer = (use: (mailer: MailerShape) => Effect.Effect<void>) => use;`,
        `const mailerLayer = (binding: MailerShape) => Layer.succeed(Mailer, binding);`,
        `interface Harness { readonly recorder: RecorderShape; }`,
        `class Handler { readonly mailer: MailerShape; }`,
        `class Handler { constructor(private readonly mailer: MailerShape) {} }`,
      ],
    });

    expect(reports.allowed).toStrictEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(reports.rejected).toStrictEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });
});
