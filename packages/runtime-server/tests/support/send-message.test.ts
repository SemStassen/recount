import { describe, expect, it } from "@effect/vitest";
import { SupportMessage } from "@recount/domain/support";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Ref } from "effect";

import { SupportOperations } from "#capabilities/support";
import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

type SupportMessageSender = Parameters<
  Mailer["Service"]["sendSupportMessage"]
>[0]["sender"];

describe("sending a support message", () => {
  it.effect("sends it from the acting Workspace Member's User", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const rateLimitKeys = yield* Ref.make<ReadonlyArray<string>>([]);
      const senders = yield* Ref.make<ReadonlyArray<SupportMessageSender>>([]);

      yield* Effect.gen(function* () {
        const supportOperations = yield* SupportOperations;

        yield* supportOperations.sendMessage(
          SupportMessage.make("The timer stopped.")
        );
      }).pipe(
        asWorkspaceMember(workspaceMember),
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
          id: workspaceMember.user.id,
          fullName: workspaceMember.user.fullName,
          email: workspaceMember.user.email,
        },
      ]);
      expect(yield* Ref.get(rateLimitKeys)).toStrictEqual([
        workspaceMember.user.id,
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
