import { IntegrationId } from "@recount/kernel";
import * as S from "effect/Schema";

export const IntegrationProvider = S.Literals(["linear"]);
export type IntegrationProvider = typeof IntegrationProvider.Type;

/** A workspace's authenticated connection to an external provider account. */
export type Integration = typeof Integration.Type;
export const Integration = S.Struct({
  id: IntegrationId,
  provider: IntegrationProvider,
  externalAccountId: S.NonEmptyString,
});
