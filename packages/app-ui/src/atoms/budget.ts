import { ProjectBurn } from "@recount/domain/budget";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

export const listProjectBurnsQuery = workspaceQuery(
  "v1/budget/list-project-burns",
  {
    schema: Schema.Array(ProjectBurn),
    reactivityKeys: workspaceReactivityKeys("billing", "timeEntries"),
  }
);
