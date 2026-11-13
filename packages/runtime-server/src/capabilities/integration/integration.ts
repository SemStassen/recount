import { IntegrationProvider } from "@recount/domain/connector";
import { IntegrationId, WorkspaceMemberId } from "@recount/kernel";
import { Schema } from "effect";

export const Integration = Schema.Struct({
  id: IntegrationId,
  provider: IntegrationProvider.pick(["linear"]),
  createdByWorkspaceMemberId: WorkspaceMemberId,
});

export type Integration = typeof Integration.Type;
