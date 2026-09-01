import { IntegrationId } from "@recount/kernel";
import * as S from "effect/Schema";

export const IntegrationProvider = S.Literals(["linear"]);

export type Integration = typeof Integration.Type;
export const Integration = S.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
});
