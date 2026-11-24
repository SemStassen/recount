import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import {
  SendSupportMessageCommand,
  SupportMessage,
} from "@recount/domain/support";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import { Mailer } from "@recount/notifications-shared";
import { Effect, Exit } from "effect";

import { RateLimits } from "#rate-limits";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  deliverAs,
  pgliteRuntimeTestLayer,
  unexpectedMailer,
} from "../harness/runtime.ts";

describe("sending a support message", () => {
  it.effect(
    "sends again after a failed send, and not once the message is logged",
    () => {
      const attempts: Array<"failed" | "sent"> = [];

      return Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const envelope = WorkspaceCommandEnvelope.make({
          command: SendSupportMessageCommand.make({
            message: SupportMessage.make("Help"),
          }),
        });

        const failed = yield* deliverAs(member)(envelope).pipe(Effect.exit);

        expect(Exit.hasDies(failed)).toBe(true);
        expect(
          yield* database.drizzle.select().from(commandLogTable)
        ).toStrictEqual([]);

        yield* deliverAs(member)(envelope);
        yield* deliverAs(member)(envelope);

        expect(attempts).toStrictEqual(["failed", "sent"]);
      }).pipe(
        Effect.provideService(
          Mailer,
          Mailer.of({
            ...unexpectedMailer,
            sendSupportMessage: () => {
              if (attempts.length === 0) {
                attempts.push("failed");

                return Effect.die(new Error("Mail delivery unavailable"));
              }

              attempts.push("sent");

              return Effect.void;
            },
          })
        ),
        Effect.provideService(
          RateLimits,
          RateLimits.of({ allows: () => Effect.succeed(true) })
        ),
        Effect.provide(pgliteRuntimeTestLayer)
      );
    }
  );
});
