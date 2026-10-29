import { CurrencyCode } from "@recount/domain/billing";
import { WorkspaceId } from "@recount/kernel";
import { Effect, Schema } from "effect";

export const CreateBillingSettingsCommand = Schema.Struct({
  workspaceId: WorkspaceId,
  currency: CurrencyCode.pipe(
    Schema.withConstructorDefault(Effect.succeed(CurrencyCode.make("EUR")))
  ),
});

export type CreateBillingSettingsCommand =
  typeof CreateBillingSettingsCommand.Type;
