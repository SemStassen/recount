import type {
  WorkspaceAccessDeniedError,
  WorkspaceActorShape,
} from "@recount/kernel";
import { Context } from "effect";
import type { Effect } from "effect";

interface WorkspaceActorVerifierShape {
  readonly verifyActiveActor: Effect.Effect<
    WorkspaceActorShape,
    WorkspaceAccessDeniedError
  >;
}

export class WorkspaceActorVerifier extends Context.Service<
  WorkspaceActorVerifier,
  WorkspaceActorVerifierShape
>()("@recount/sync/WorkspaceActorVerifier") {}
