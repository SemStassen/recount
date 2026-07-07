import type { WorkspaceId } from "@recount/core";

import { Project } from "./project.entity";

export const makeProjectEntity = (params: {
  readonly workspaceId: WorkspaceId;
  readonly project: typeof Project.create.Type;
}) =>
  Project.makeEffect({
    ...params.project,
    workspaceId: params.workspaceId,
    isBillable: params.project.isBillable ?? false,
  });
