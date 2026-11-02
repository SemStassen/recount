import { describe } from "@effect/vitest";

import { noServiceParamsRule } from "../rules/no-service-params.ts";
import { ruleTester } from "./rule-tester.ts";

describe("no-service-params", () => {
  describe("rejects service Shapes passed as parameters or stored in fields", () => {
    ruleTester.run("no-service-params", noServiceParamsRule, {
      valid: [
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
      invalid: [
        {
          code: `const createMenu = (recorder: Context.Service.Shape<typeof Recorder>) => recorder;`,
          errors: 1,
        },
        {
          code: `function check(probe: Context.Service.Shape<typeof Client>["getHealth"]) { return probe; }`,
          errors: 1,
        },
        {
          code: `const build = ({ recorder }: { recorder: Context.Service.Shape<typeof Recorder> }) => recorder;`,
          errors: 1,
        },
        {
          code: `interface Session { readonly client: Context.Service.Shape<typeof Client>; }`,
          errors: 1,
        },
        {
          code: `type Probe = (client: Context.Service.Shape<typeof Client>) => void;`,
          errors: 1,
        },
        {
          code: `const useMailer = (use: (mailer: MailerShape) => Effect.Effect<void>) => use;`,
          errors: 1,
        },
        {
          code: `const mailerLayer = (binding: MailerShape) => Layer.succeed(Mailer, binding);`,
          errors: 1,
        },
        {
          code: `interface Harness { readonly recorder: RecorderShape; }`,
          errors: 1,
        },
        { code: `class Handler { readonly mailer: MailerShape; }`, errors: 1 },
        {
          code: `class Handler { constructor(private readonly mailer: MailerShape) {} }`,
          errors: 1,
        },
      ],
    });
  });
});
