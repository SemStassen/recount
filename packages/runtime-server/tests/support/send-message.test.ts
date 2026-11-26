import { describe, expect, it } from "@effect/vitest";
import {
  SendSupportMessageCommand,
  SupportMessage,
} from "@recount/domain/support";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Ref } from "effect";

import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { SupportOperations } from "../../src/capabilities/support/index.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

type SupportMessageSender = Parameters<
  Mailer["Service"]["sendSupportMessage"]
>[0]["sender"];

describe("sending a support message", () => {
  it.effect("sends it from the acting member's User", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const rateLimitKeys = yield* Ref.make<ReadonlyArray<string>>([]);
      const senders = yield* Ref.make<ReadonlyArray<SupportMessageSender>>([]);

      yield* SupportOperations.pipe(
        Effect.flatMap((supportOperations) =>
          supportOperations["support/SendSupportMessage"](
            SendSupportMessageCommand.make({
              message: SupportMessage.make("The timer stopped."),
            })
          )
        ),
        asWorkspaceMember(member),
        Effect.provideService(
          Mailer,
          Mailer.of({
            ...unexpectedMailer,
            sendSupportMessage: ({ sender }) =>
              Ref.update(senders, (sent) => [...sent, sender]),
          })
        ),
        Effect.provideService(
          RateLimits,
          RateLimits.of({
            allows: (_name, key) =>
              Ref.update(rateLimitKeys, (keys) => [...keys, key]).pipe(
                Effect.as(true)
              ),
          })
        )
      );

      expect(yield* Ref.get(senders)).toStrictEqual([
        {
          id: member.user.id,
          fullName: member.user.fullName,
          email: member.user.email,
        },
      ]);
      expect(yield* Ref.get(rateLimitKeys)).toStrictEqual([member.user.id]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
