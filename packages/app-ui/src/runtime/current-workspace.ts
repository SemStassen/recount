import type { WorkspaceId } from "@recount/kernel";
import { Context } from "effect";

interface CurrentWorkspaceShape {
  readonly id: WorkspaceId;
}

export class CurrentWorkspace extends Context.Service<
  CurrentWorkspace,
  CurrentWorkspaceShape
>()("@recount/app-ui/CurrentWorkspace") {}
