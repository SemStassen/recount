import { Spend } from "@recount/domain/spend";
import { ProjectId } from "@recount/kernel";
import { Schema } from "effect";

import { workspaceReactivityKeys } from "./reactivity-keys.ts";
import { workspaceQuery } from "./workspace-rpc.ts";

const SpendView = Schema.Struct({
  ...Spend.fields,
  memberTime: Schema.Array(
    Schema.Struct({
      projectId: ProjectId,
      duration: Schema.DurationFromMillis,
    })
  ),
});

export type SpendView = typeof SpendView.Type;

export const listSpendsQuery = workspaceQuery("v1/spend/list", {
  schema: Schema.Array(SpendView),
  reactivityKeys: workspaceReactivityKeys("spends", "timeEntries"),
});
