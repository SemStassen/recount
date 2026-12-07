import type { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import { Effect } from "effect";

import { askConfirmation } from "#runtime/confirmation.ts";

import type { Action } from "./action.ts";
import { isActionPending, withActionRun } from "./pending-action-runs.ts";

export const runAction = Effect.fnUntraced(
  function* <Subject>(
    action: Action<Subject>,
    subject: Subject,
    selfWorkspaceMember: ActiveWorkspaceMemberView
  ) {
    const runKey = action.runKey(subject);

    if (
      !action.isAvailable(subject, selfWorkspaceMember) ||
      (yield* isActionPending(runKey))
    ) {
      return;
    }

    const question = action.confirmation(subject);

    if (question !== null && !(yield* askConfirmation(question))) {
      return;
    }

    yield* withActionRun(runKey, action.run(subject));
  },
  Effect.scoped,
  (effect, action) =>
    effect.pipe(
      Effect.annotateLogs({ action: action.id }),
      Effect.withSpan("action", { attributes: { id: action.id } })
    )
);
