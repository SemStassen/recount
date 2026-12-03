import { WorkspaceMemberLookupRepository } from "@recount/domain/workspace-member/operations";
import { WorkspaceActor } from "@recount/kernel";
import { Effect, Option } from "effect";

export const makeGetActingUser = Effect.gen(function* () {
  const workspaceMemberLookupRepository =
    yield* WorkspaceMemberLookupRepository;

  const { workspaceMemberId } = yield* WorkspaceActor;

  return Effect.fnUntraced(function* () {
    const user =
      yield* workspaceMemberLookupRepository.findUser(workspaceMemberId);

    if (Option.isNone(user)) {
      return yield* Effect.die(
        new Error("Verified active WorkspaceActor has no User.")
      );
    }

    return user.value;
  });
});
